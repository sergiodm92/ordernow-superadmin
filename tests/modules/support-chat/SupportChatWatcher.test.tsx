import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.setConfig({ testTimeout: 30_000 });

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const toast = vi.hoisted(() => ({ info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const service = vi.hoisted(() => ({ getAdminInbox: vi.fn(), getAdminUnread: vi.fn() }));
vi.mock("@/modules/support-chat/services/supportChatService", () => service);

import { OPEN_CHAT_ACTION, SupportChatWatcher, TOAST_DURATION_MS } from "@/modules/support-chat/components/SupportChatWatcher";
import { supportChatKeys } from "@/modules/support-chat/hooks/queryKeys";
import { useOpenThreadStore } from "@/modules/support-chat/store/openThread";
import { makeInboxItem, makeInboxPage } from "../../helpers/supportChat";

const row = (id: number, name: string, messageId: number, unread: number, preview = "hola") =>
  makeInboxItem({
    establishment: { id, name, logoUrl: null, city: null },
    unread,
    lastMessage: { ...makeInboxItem().lastMessage!, id: messageId, preview },
  });

const renderWatcher = async (initial: ReturnType<typeof row>[]) => {
  service.getAdminInbox.mockResolvedValue(makeInboxPage(initial));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SupportChatWatcher />
    </QueryClientProvider>
  );
  await waitFor(() => expect(service.getAdminInbox).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(client.getQueryData(supportChatKeys.unreadRows)).toBeDefined());
  // let the watcher take its first read as the baseline (what was there when the page loaded)
  await act(async () => undefined);

  /** What the next read of the unread conversations answers, and the read itself (an event or a poll). */
  const arrive = async (rows: ReturnType<typeof row>[]) => {
    service.getAdminInbox.mockResolvedValue(makeInboxPage(rows));
    await act(async () => {
      await client.invalidateQueries({ queryKey: supportChatKeys.unreadRows });
      // react-query tells its observers on a 0 ms timer after the fetch settles
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  };
  return { client, arrive };
};

beforeEach(() => {
  vi.clearAllMocks();
  useOpenThreadStore.setState({ establishmentId: null });
});

describe("SupportChatWatcher", () => {
  it("lee las conversaciones sin leer (hasta 100) y NO avisa de lo que ya estaba al cargar la página", async () => {
    await renderWatcher([row(5, "Pizzería Napoli", 50, 3)]);

    expect(service.getAdminInbox).toHaveBeenCalledWith({ page: 0, size: 100, tab: "unread" });
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("un mensaje nuevo de un restaurante: toast info 'Mensaje de <Restaurante>', 10 s, con su vista previa y 'Abrir el chat'", async () => {
    const { arrive } = await renderWatcher([]);

    await arrive([row(5, "Pizzería Napoli", 60, 1, "¿Cuándo se acredita el pago?")]);

    expect(toast.info).toHaveBeenCalledTimes(1);
    const [title, options] = toast.info.mock.calls[0];
    expect(title).toBe("Mensaje de Pizzería Napoli");
    expect(options).toMatchObject({
      description: "¿Cuándo se acredita el pago?",
      duration: TOAST_DURATION_MS,
      id: "support-chat:5:60",
      action: { label: OPEN_CHAT_ACTION },
    });
    expect(TOAST_DURATION_MS).toBe(10_000);

    options.action.onClick();
    expect(router.push).toHaveBeenCalledWith("/dashboard/chat?restaurante=5");
  });

  it("varios restaurantes a la vez: 'Tenés N mensajes nuevos de restaurantes', y la acción abre la bandeja", async () => {
    const { arrive } = await renderWatcher([]);

    await arrive([row(5, "Pizzería Napoli", 60, 2), row(6, "Sushi Kaze", 61, 1)]);

    const [title, options] = toast.info.mock.calls[0];
    expect(title).toBe("Tenés 3 mensajes nuevos de restaurantes");
    options.action.onClick();
    expect(router.push).toHaveBeenCalledWith("/dashboard/chat");
  });

  it("no repite el aviso en la relectura siguiente (reconexión, sondeo)", async () => {
    const { arrive } = await renderWatcher([]);

    await arrive([row(5, "Pizzería Napoli", 60, 1)]);
    await arrive([row(5, "Pizzería Napoli", 60, 1)]);
    await arrive([row(5, "Pizzería Napoli", 60, 1)]);

    expect(toast.info).toHaveBeenCalledTimes(1);
  });

  it("con esa conversación abierta en el chat no avisa, y tampoco después de cerrarla", async () => {
    const { arrive } = await renderWatcher([]);
    useOpenThreadStore.setState({ establishmentId: 5 });

    await arrive([row(5, "Pizzería Napoli", 60, 1)]);
    expect(toast.info).not.toHaveBeenCalled();

    useOpenThreadStore.setState({ establishmentId: null });
    await arrive([row(5, "Pizzería Napoli", 60, 1)]);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("con OTRA conversación abierta sí avisa", async () => {
    const { arrive } = await renderWatcher([]);
    useOpenThreadStore.setState({ establishmentId: 7 });

    await arrive([row(5, "Pizzería Napoli", 60, 1)]);

    expect(toast.info).toHaveBeenCalledTimes(1);
  });
});
