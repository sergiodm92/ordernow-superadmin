import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.setConfig({ testTimeout: 30_000 });

const service = vi.hoisted(() => ({
  markAdminRead: vi.fn(),
  sendAdminMessage: vi.fn(),
  editSupportMessage: vi.fn(),
  deleteSupportMessage: vi.fn(),
  getAdminUnread: vi.fn(),
}));
vi.mock("@/modules/support-chat/services/supportChatService", () => service);

import { SupportRealtimeProvider } from "@/modules/support-chat/hooks/useSupportRealtime";
import { MARK_READ_RETRY_MS, useMarkRead } from "@/modules/support-chat/hooks/useSupportMutations";
import { supportChatKeys } from "@/modules/support-chat/hooks/queryKeys";
import type { ThreadView } from "@/modules/support-chat/hooks/useSupportQueries";
import { createSupportSocket } from "@/modules/support-chat/utils/supportSocket";
import { makeAxiosError } from "../../helpers/rbac";
import { fakeStompFactory } from "../../helpers/fakeStomp";
import { makeMessage, makeMine, makeThread } from "../../helpers/supportChat";

const messages = [makeMessage({ id: 7 }), makeMine({ id: 8 }), makeMessage({ id: 9 })];

interface Props {
  nearBottom: boolean;
  messages: typeof messages;
}

const setup = ({ socket = false } = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const thread = makeThread();
  const { messages: _m, hasMore, ...meta } = thread;
  client.setQueryData<ThreadView>(supportChatKeys.thread(12), { messages, meta, hasMore });
  const invalidate = vi.spyOn(client, "invalidateQueries").mockResolvedValue();
  const factory = fakeStompFactory();
  const createSocket = () => createSupportSocket({ createClient: factory.createClient, getConnectHeaders: async () => ({}), random: () => 0 });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      {socket ? <SupportRealtimeProvider createSocket={createSocket}>{children}</SupportRealtimeProvider> : children}
    </QueryClientProvider>
  );
  const hook = renderHook(
    ({ nearBottom, messages: current }: Props) =>
      useMarkRead({ establishmentId: 12, messages: current, readUpTo: 0, dataEstablishmentId: 12, nearBottom }),
    { wrapper, initialProps: { nearBottom: true, messages } as Props }
  );
  return { client, invalidate, factory, ...hook };
};

const settle = () => act(() => vi.advanceTimersByTimeAsync(0));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  service.markAdminRead.mockResolvedValue({ readUpTo: 9, unread: 0 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useMarkRead: reintentos", () => {
  it("un fallo se reintenta solo, con espera corta (2 s y luego 5 s), y no más de eso", async () => {
    service.markAdminRead.mockRejectedValue(makeAxiosError(500, "boom"));
    setup();
    await settle();
    expect(service.markAdminRead).toHaveBeenCalledTimes(1);

    await act(() => vi.advanceTimersByTimeAsync(MARK_READ_RETRY_MS[0] - 1));
    expect(service.markAdminRead).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(service.markAdminRead).toHaveBeenCalledTimes(2);

    await act(() => vi.advanceTimersByTimeAsync(MARK_READ_RETRY_MS[1]));
    expect(service.markAdminRead).toHaveBeenCalledTimes(3);

    // out of retries: it waits for the next gate instead of hammering the API
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(service.markAdminRead).toHaveBeenCalledTimes(3);
  });

  it("si el reintento funciona, se detiene ahí", async () => {
    service.markAdminRead.mockRejectedValueOnce(makeAxiosError(500, "boom")).mockResolvedValue({ readUpTo: 9, unread: 0 });
    setup();
    await settle();

    await act(() => vi.advanceTimersByTimeAsync(MARK_READ_RETRY_MS[0]));
    expect(service.markAdminRead).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(service.markAdminRead).toHaveBeenCalledTimes(2);
  });

  it("agotados los reintentos, la próxima compuerta (volver al final del hilo) lo vuelve a intentar", async () => {
    service.markAdminRead.mockRejectedValue(makeAxiosError(500, "boom"));
    const { rerender } = setup();
    await settle();
    await act(() => vi.advanceTimersByTimeAsync(MARK_READ_RETRY_MS[0]));
    await act(() => vi.advanceTimersByTimeAsync(MARK_READ_RETRY_MS[1]));
    expect(service.markAdminRead).toHaveBeenCalledTimes(3);

    service.markAdminRead.mockResolvedValue({ readUpTo: 9, unread: 0 });
    rerender({ nearBottom: false, messages });
    rerender({ nearBottom: true, messages });
    await settle();

    expect(service.markAdminRead).toHaveBeenCalledTimes(4);
    expect(service.markAdminRead).toHaveBeenLastCalledWith(12, 9);
  });
});

describe("useMarkRead: lecturas de más", () => {
  it("con el socket CONECTADO no relee la bandeja ni los contadores al terminar: lo hace el evento SUPPORT_READ", async () => {
    const { factory, invalidate, client } = setup({ socket: true });
    await settle();
    act(() => factory.latest().openAndConfirm());
    await act(() => vi.advanceTimersByTimeAsync(0));
    invalidate.mockClear();

    // a new message from the restaurant arrives -> it is marked
    const next = [...messages, makeMessage({ id: 10 })];
    service.markAdminRead.mockResolvedValue({ readUpTo: 10, unread: 0 });
    act(() => {
      client.setQueryData(supportChatKeys.thread(12), (data: ThreadView) => ({ ...data, messages: next }));
    });
    await settle();

    expect(service.markAdminRead).toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
    expect(client.getQueryData<ThreadView>(supportChatKeys.thread(12))?.meta.readUpTo).toBe(9);
  });

  it("sin socket (el sondeo es lo único que avisa) sí relee los contadores y la bandeja", async () => {
    const { invalidate } = setup();
    await settle();

    expect(service.markAdminRead).toHaveBeenCalledWith(12, 9);
    const keys = invalidate.mock.calls.map(([filters]) => (filters as { queryKey: readonly unknown[] }).queryKey);
    expect(keys).toEqual(expect.arrayContaining([supportChatKeys.unread, supportChatKeys.unreadRows, supportChatKeys.inboxAll]));
  });

  it("el puntero de lectura del hilo en caché sube al responder el servidor", async () => {
    const { client } = setup();
    await settle();
    expect(client.getQueryData<ThreadView>(supportChatKeys.thread(12))?.meta.readUpTo).toBe(9);
  });
});
