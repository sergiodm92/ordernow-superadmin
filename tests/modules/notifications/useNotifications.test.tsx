import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.setConfig({ testTimeout: 30_000 });

const service = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  getUnreadCount: vi.fn(),
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  createNotification: vi.fn(),
}));
vi.mock("@/modules/notifications/services/notificationService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import {
  UNREAD_COUNT_POLL_MS,
  UNREAD_COUNT_QUERY_KEY,
  useMarkAllAsRead,
  useMarkAsRead,
  useNotificationsInbox,
  useNotificationsPage,
  useUnreadCount,
} from "@/modules/notifications/hooks/useNotifications";
import { makeAxiosError } from "../../helpers/rbac";
import { makeNotification, makeNotificationPage } from "../../helpers/notifications";

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

const wrapperFor =
  (client: QueryClient) =>
  ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

const setVisibility = (state: "visible" | "hidden") =>
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });

beforeEach(() => {
  vi.clearAllMocks();
  setVisibility("visible");
});

afterEach(() => {
  vi.useRealTimers();
  setVisibility("visible");
});

describe("useUnreadCount", () => {
  it("lee el contador real del backend", async () => {
    service.getUnreadCount.mockResolvedValue(7);

    const { result } = renderHook(() => useUnreadCount(), { wrapper: wrapperFor(newClient()) });

    await waitFor(() => expect(result.current.data).toBe(7));
    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);
  });

  it("vuelve a preguntar cada minuto", async () => {
    vi.useFakeTimers();
    service.getUnreadCount.mockResolvedValueOnce(1).mockResolvedValueOnce(2);

    const { result } = renderHook(() => useUnreadCount(), { wrapper: wrapperFor(newClient()) });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.data).toBe(1);

    await act(() => vi.advanceTimersByTimeAsync(UNREAD_COUNT_POLL_MS));
    // react-query notifies its observers on a 0 ms timer scheduled after the fetch settles
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(service.getUnreadCount).toHaveBeenCalledTimes(2);
    expect(result.current.data).toBe(2);
  });

  it("no pregunta mientras la pestaña está oculta", async () => {
    vi.useFakeTimers();
    service.getUnreadCount.mockResolvedValue(3);

    renderHook(() => useUnreadCount(), { wrapper: wrapperFor(newClient()) });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);

    setVisibility("hidden");
    await act(() => vi.advanceTimersByTimeAsync(UNREAD_COUNT_POLL_MS * 3));

    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403])("deja de preguntar si el backend lo rechaza con %s (no hay permiso que reintentar)", async (status) => {
    vi.useFakeTimers();
    service.getUnreadCount.mockRejectedValue(makeAxiosError(status, "Forbidden"));

    const { result } = renderHook(() => useUnreadCount(), { wrapper: wrapperFor(newClient()) });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.isError).toBe(true);

    await act(() => vi.advanceTimersByTimeAsync(UNREAD_COUNT_POLL_MS * 3));

    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);
  });

  it("sigue preguntando tras un error de red o un 500", async () => {
    vi.useFakeTimers();
    service.getUnreadCount.mockRejectedValueOnce(makeAxiosError(500, "boom")).mockResolvedValueOnce(4);

    const { result } = renderHook(() => useUnreadCount(), { wrapper: wrapperFor(newClient()) });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.isError).toBe(true);

    await act(() => vi.advanceTimersByTimeAsync(UNREAD_COUNT_POLL_MS));
    // react-query notifies its observers on a 0 ms timer scheduled after the fetch settles
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(result.current.data).toBe(4);
  });
});

describe("useNotificationsPage / useNotificationsInbox", () => {
  it("la página pide el índice 0-based tal cual (el backend cuenta desde 0)", async () => {
    service.getNotifications.mockResolvedValue(makeNotificationPage([makeNotification()]));

    const { result } = renderHook(() => useNotificationsPage(2, 10), { wrapper: wrapperFor(newClient()) });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(service.getNotifications).toHaveBeenCalledWith(2, 10);
  });

  it("el popover acumula páginas con 'cargar más' hasta la última (number + 1 === totalPages)", async () => {
    service.getNotifications
      .mockResolvedValueOnce(makeNotificationPage([makeNotification({ id: "n1" })], { number: 0, totalPages: 2 }))
      .mockResolvedValueOnce(makeNotificationPage([makeNotification({ id: "n2" })], { number: 1, totalPages: 2 }));

    const { result } = renderHook(() => useNotificationsInbox(), { wrapper: wrapperFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(true);

    await act(() => result.current.fetchNextPage());

    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(service.getNotifications).toHaveBeenLastCalledWith(1, 10);
    expect(result.current.hasNextPage).toBe(false);
  });

  it("no pide nada mientras el popover está cerrado (enabled: false)", () => {
    renderHook(() => useNotificationsInbox(false), { wrapper: wrapperFor(newClient()) });

    expect(service.getNotifications).not.toHaveBeenCalled();
  });
});

describe("useMarkAsRead / useMarkAllAsRead", () => {
  const seed = (client: QueryClient) => {
    const unread = makeNotification({ id: "n1" });
    const alsoUnread = makeNotification({ id: "n2" });
    client.setQueryData(UNREAD_COUNT_QUERY_KEY, 2);
    client.setQueryData(["notifications", "page", { page: 0, size: 10 }], makeNotificationPage([unread, alsoUnread]));
    return { unread, alsoUnread };
  };

  it("marca una como leída: la fila y el contador cambian al instante y se llama al backend con su id", async () => {
    const client = newClient();
    seed(client);
    let release: () => void = () => undefined;
    service.markAsRead.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    service.getUnreadCount.mockResolvedValue(1);
    service.getNotifications.mockResolvedValue(makeNotificationPage([makeNotification({ id: "n1", isRead: true })]));

    const { result } = renderHook(() => useMarkAsRead(), { wrapper: wrapperFor(client) });
    act(() => result.current.mutate("n1"));

    // Optimista: todavía sin respuesta del backend
    await waitFor(() => expect(client.getQueryData(UNREAD_COUNT_QUERY_KEY)).toBe(1));
    const page = client.getQueryData<ReturnType<typeof makeNotificationPage>>(["notifications", "page", { page: 0, size: 10 }]);
    expect(page?.content.map((n) => [n.id, n.isRead])).toEqual([
      ["n1", true],
      ["n2", false],
    ]);
    expect(service.markAsRead).toHaveBeenCalledWith("n1");

    await act(async () => release());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("si el backend falla avisa en español y vuelve a pedir el estado real", async () => {
    const client = newClient();
    seed(client);
    service.markAsRead.mockRejectedValue(makeAxiosError(404, "Notification not found"));
    service.getUnreadCount.mockResolvedValue(2);
    service.getNotifications.mockResolvedValue(makeNotificationPage([makeNotification({ id: "n1" }), makeNotification({ id: "n2" })]));

    const { result } = renderHook(() => useMarkAsRead(), { wrapper: wrapperFor(client) });
    act(() => result.current.mutate("n1"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No se pudo marcar la notificación como leída."));
    // El contador vuelve al valor del backend (la query de contador estaba montada por nadie: solo se invalida)
    await waitFor(() => expect(client.getQueryState(UNREAD_COUNT_QUERY_KEY)?.isInvalidated).toBe(true));
  });

  it("marca todas como leídas: contador en 0 y todas las filas leídas", async () => {
    const client = newClient();
    seed(client);
    service.markAllAsRead.mockResolvedValue(undefined);
    service.getUnreadCount.mockResolvedValue(0);

    const { result } = renderHook(() => useMarkAllAsRead(), { wrapper: wrapperFor(client) });
    act(() => result.current.mutate());

    await waitFor(() => expect(service.markAllAsRead).toHaveBeenCalledTimes(1));
    expect(client.getQueryData(UNREAD_COUNT_QUERY_KEY)).toBe(0);
    const page = client.getQueryData<ReturnType<typeof makeNotificationPage>>(["notifications", "page", { page: 0, size: 10 }]);
    expect(page?.content.every((n) => n.isRead)).toBe(true);
  });
});
