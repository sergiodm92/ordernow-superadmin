import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.setConfig({ testTimeout: 30_000 });

// The provider reads the real service only to renew the session: no HTTP here.
vi.mock("@/modules/support-chat/services/supportChatService", () => ({ getAdminUnread: vi.fn() }));

import { supportChatKeys } from "@/modules/support-chat/hooks/queryKeys";
import {
  REFRESH_DEBOUNCE_MS,
  REFRESH_MIN_INTERVAL_MS,
  SupportRealtimeProvider,
  keysForEvent,
  useSupportRealtime,
  useSupportThreadTopic,
} from "@/modules/support-chat/hooks/useSupportRealtime";
import { createSupportSocket } from "@/modules/support-chat/utils/supportSocket";
import { fakeStompFactory } from "../../helpers/fakeStomp";

const frame = (overrides: object = {}) => ({
  eventType: "SUPPORT_MESSAGE",
  establishmentId: 12,
  messageId: 120,
  side: "RESTAURANT",
  createdAt: "2026-12-01T12:00:00Z",
  ...overrides,
});

const setup = () => {
  const factory = fakeStompFactory();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries").mockResolvedValue();
  const createSocket = () => createSupportSocket({ createClient: factory.createClient, getConnectHeaders: async () => ({}), random: () => 0 });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <SupportRealtimeProvider createSocket={createSocket}>{children}</SupportRealtimeProvider>
    </QueryClientProvider>
  );
  /** Lets the connection attempt (it awaits the CONNECT headers) start. */
  const started = () => act(() => vi.advanceTimersByTimeAsync(0));
  return { factory, invalidate, wrapper, started };
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("SupportRealtimeProvider", () => {
  it("abre la conexión al montarse, se suscribe a la bandeja entera y publica el estado", async () => {
    const { factory, wrapper, started } = setup();
    const { result, unmount } = renderHook(() => useSupportRealtime(), { wrapper });
    await started();

    expect(factory.latest().activated).toBe(true);
    expect(result.current.status).toBe("connecting");

    act(() => factory.latest().openAndConfirm());
    expect(result.current.status).toBe("connected");
    expect(factory.latest().subscribeCalls).toEqual(["/topic/support-admin"]);

    unmount();
    expect(factory.latest().deactivated).toBe(true);
  });

  it("NO lee nada antes del RECEIPT: el CONNECTED solo no es una conexión", async () => {
    const { factory, invalidate, wrapper, started } = setup();
    const { result } = renderHook(() => useSupportRealtime(), { wrapper });
    await started();

    act(() => factory.latest().open());
    expect(result.current.status).toBe("connecting");
    expect(invalidate).not.toHaveBeenCalled();

    act(() => factory.latest().confirm());
    expect(result.current.status).toBe("connected");
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["support-chat"] });
  });

  it("con un token rechazado (CONNECTED y luego ERROR, una y otra vez) no se lee nada, el estado nunca es 'connected' y los intentos se espacian", async () => {
    const { factory, invalidate, wrapper, started } = setup();
    const { result } = renderHook(() => useSupportRealtime(), { wrapper });
    await started();

    for (const wait of [3_000, 6_000, 12_000]) {
      act(() => {
        factory.latest().open();
        factory.latest().refuse();
      });
      expect(result.current.status).toBe("disconnected");
      await act(() => vi.advanceTimersByTimeAsync(wait));
    }

    expect(factory.clients).toHaveLength(4);
    expect(invalidate).not.toHaveBeenCalled();
    expect(result.current.status).not.toBe("connected");
  });

  it("al RE-conectar (confirmado) lee todo otra vez: nada se reenvía a quien estuvo ausente", async () => {
    const { factory, invalidate, wrapper, started } = setup();
    renderHook(() => useSupportRealtime(), { wrapper });
    await started();

    act(() => factory.latest().openAndConfirm());
    expect(invalidate).toHaveBeenCalledTimes(1);

    act(() => factory.latest().drop());
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    act(() => factory.latest().openAndConfirm());
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it("cualquier evento hace releer lo que muestra la pantalla; una ráfaga cuenta como UNA lectura", async () => {
    const { factory, invalidate, wrapper, started } = setup();
    renderHook(() => useSupportRealtime(), { wrapper });
    await started();
    act(() => factory.latest().openAndConfirm());
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_MIN_INTERVAL_MS));
    invalidate.mockClear();

    act(() => {
      factory.latest().emit("/topic/support-admin", frame());
      factory.latest().emit("/topic/support-admin", frame({ eventType: "SUPPORT_READ", side: "PLATFORM" }));
      factory.latest().emit("/topic/support-admin", frame({ eventType: "SUPPORT_MESSAGE_EDITED" }));
    });
    expect(invalidate).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(REFRESH_DEBOUNCE_MS));
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["support-chat"] });
  });

  it("un puntero de lectura que se mueve solo refresca contadores: el de la plataforma (insignia y bandeja) o el del restaurante (los tildes del hilo)", async () => {
    const { factory, invalidate, wrapper, started } = setup();
    renderHook(() => useSupportRealtime(), { wrapper });
    await started();
    act(() => factory.latest().openAndConfirm());
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_MIN_INTERVAL_MS));
    invalidate.mockClear();

    act(() => factory.latest().emit("/topic/support-admin", frame({ eventType: "SUPPORT_READ", side: "PLATFORM" })));
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_DEBOUNCE_MS));
    expect(invalidate.mock.calls.map(([filters]) => (filters as { queryKey: unknown }).queryKey)).toEqual([
      supportChatKeys.unread,
      supportChatKeys.unreadRows,
      supportChatKeys.inboxAll,
    ]);

    await act(() => vi.advanceTimersByTimeAsync(REFRESH_MIN_INTERVAL_MS));
    invalidate.mockClear();
    act(() => factory.latest().emit("/topic/support-admin", frame({ eventType: "SUPPORT_READ", side: "RESTAURANT", establishmentId: 12 })));
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_DEBOUNCE_MS));
    expect(invalidate.mock.calls.map(([filters]) => (filters as { queryKey: unknown }).queryKey)).toEqual([supportChatKeys.thread(12)]);
  });

  it("si en la misma ráfaga hay un mensaje y una lectura, gana lo más amplio: se relee todo UNA vez", async () => {
    const { factory, invalidate, wrapper, started } = setup();
    renderHook(() => useSupportRealtime(), { wrapper });
    await started();
    act(() => factory.latest().openAndConfirm());
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_MIN_INTERVAL_MS));
    invalidate.mockClear();

    act(() => {
      factory.latest().emit("/topic/support-admin", frame({ eventType: "SUPPORT_READ", side: "PLATFORM" }));
      factory.latest().emit("/topic/support-admin", frame());
    });
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_DEBOUNCE_MS));

    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["support-chat"] });
  });

  it("nunca más de una lectura por segundo, por muchos eventos que lleguen", async () => {
    const { factory, invalidate, wrapper, started } = setup();
    renderHook(() => useSupportRealtime(), { wrapper });
    await started();
    act(() => factory.latest().openAndConfirm());
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_MIN_INTERVAL_MS));
    invalidate.mockClear();

    // a first burst: read after the 150 ms debounce
    act(() => factory.latest().emit("/topic/support-admin", frame()));
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_DEBOUNCE_MS));
    expect(invalidate).toHaveBeenCalledTimes(1);

    // a second one right after: it waits until a second has passed since that read
    act(() => factory.latest().emit("/topic/support-admin", frame({ messageId: 121 })));
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_MIN_INTERVAL_MS - 1));
    expect(invalidate).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(invalidate).toHaveBeenCalledTimes(2);

    // and with the quiet that follows, the next event is read after the plain debounce again
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_MIN_INTERVAL_MS));
    act(() => factory.latest().emit("/topic/support-admin", frame({ messageId: 122 })));
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_DEBOUNCE_MS));
    expect(invalidate).toHaveBeenCalledTimes(3);
  });

  it("el hilo abierto escucha además su propio tema, y lo suelta al cerrarse", async () => {
    const { factory, invalidate, wrapper, started } = setup();
    const { rerender } = renderHook(({ id }: { id: number | null }) => useSupportThreadTopic(id), {
      wrapper,
      initialProps: { id: 12 as number | null },
    });
    await started();
    act(() => factory.latest().openAndConfirm());
    // (the child's effect runs before the provider's: the order of the two is not part of the contract)
    expect([...factory.latest().subscribeCalls].sort()).toEqual(["/topic/support-admin", "/topic/support/12"]);

    await act(() => vi.advanceTimersByTimeAsync(REFRESH_MIN_INTERVAL_MS));
    invalidate.mockClear();
    act(() => {
      factory.latest().emit("/topic/support/12", frame());
    });
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_DEBOUNCE_MS));
    expect(invalidate).toHaveBeenCalledTimes(1);

    rerender({ id: null });
    expect(factory.latest().subscriptions.has("/topic/support/12")).toBe(false);
    expect(factory.latest().subscriptions.has("/topic/support-admin")).toBe(true);
  });

  it("cambiar de restaurante cambia de tema", async () => {
    const { factory, wrapper, started } = setup();
    const { rerender } = renderHook(({ id }: { id: number }) => useSupportThreadTopic(id), { wrapper, initialProps: { id: 12 } });
    await started();
    act(() => factory.latest().openAndConfirm());

    rerender({ id: 34 });

    expect(factory.latest().subscriptions.has("/topic/support/12")).toBe(false);
    expect(factory.latest().subscriptions.has("/topic/support/34")).toBe(true);
  });
});

describe("keysForEvent", () => {
  it("mensaje, edición y eliminación cambian todo; sin evento también", () => {
    for (const eventType of ["SUPPORT_MESSAGE", "SUPPORT_MESSAGE_EDITED", "SUPPORT_MESSAGE_DELETED"] as const) {
      expect(keysForEvent({ eventType, establishmentId: 1, messageId: 1, side: "RESTAURANT", createdAt: "" })).toEqual([["support-chat"]]);
    }
    expect(keysForEvent()).toEqual([["support-chat"]]);
  });
});

describe("sin proveedor", () => {
  it("las pantallas siguen funcionando sin socket: el estado es 'disconnected' (rige el sondeo)", () => {
    const { result } = renderHook(() => useSupportRealtime());
    expect(result.current.status).toBe("disconnected");
    expect(() => result.current.subscribe("/topic/x", vi.fn())()).not.toThrow();
  });
});
