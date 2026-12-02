import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { forwardRef, type AnchorHTMLAttributes } from "react";

vi.setConfig({ testTimeout: 30_000 });

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; scroll?: boolean }>(
    ({ href, children, scroll: _scroll, ...props }, ref) => (
      <a ref={ref} href={href} {...props}>
        {children}
      </a>
    )
  ),
}));

const service = vi.hoisted(() => ({
  getAdminInbox: vi.fn(),
  getAdminUnread: vi.fn(),
  getAdminThread: vi.fn(),
  sendAdminMessage: vi.fn(),
  markAdminRead: vi.fn(),
  editSupportMessage: vi.fn(),
  deleteSupportMessage: vi.fn(),
  getSupportNotice: vi.fn(),
  updateSupportNotice: vi.fn(),
  INBOX_PAGE_SIZE: 30,
  THREAD_PAGE_SIZE: 40,
}));
vi.mock("@/modules/support-chat/services/supportChatService", () => service);

// The emoji panel is a lazy web component: not what these tests are about.
vi.mock("@/modules/support-chat/components/EmojiPicker", () => ({ default: () => <div>panel de emojis</div> }));

import { SupportChatScreen } from "@/modules/support-chat/components/SupportChatScreen";
import { useOpenThreadStore } from "@/modules/support-chat/store/openThread";
import { makeAxiosError } from "../../helpers/rbac";
import { makeInboxItem, makeInboxPage, makeMessage, makeMine, makeThread } from "../../helpers/supportChat";

const setVisibility = (state: "visible" | "hidden") =>
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });

const renderScreen = (search = "") => {
  nav.search = search;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <SupportChatScreen />
    </QueryClientProvider>
  );
  return { client, ...view };
};

const todayAt = (h: number, m: number) => new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate(), h, m).toISOString();

const napoli = makeInboxItem({
  establishment: { id: 5, name: "Pizzería Napoli", logoUrl: null, city: "Rosario" },
  unread: 3,
  lastMessage: { ...makeInboxItem().lastMessage!, id: 90, preview: "¿Cuándo se acredita el pago?", createdAt: todayAt(11, 43) },
  lastMessageAt: todayAt(11, 43),
  presence: { online: true, lastSeenAt: todayAt(11, 44) },
});
const parrilla = makeInboxItem({
  unread: 0,
  lastMessage: { ...makeInboxItem().lastMessage!, id: 80, side: "PLATFORM", preview: "Ya lo vemos", createdAt: todayAt(9, 5) },
  lastMessageAt: todayAt(9, 5),
});
const kaze = makeInboxItem({
  establishment: { id: 6, name: "Sushi Kaze", logoUrl: null, city: null },
  lastMessage: null,
  lastMessageAt: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  nav.search = "";
  setVisibility("visible");
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  useOpenThreadStore.setState({ establishmentId: null });
  service.getAdminInbox.mockResolvedValue(makeInboxPage([napoli, parrilla, kaze]));
  service.getAdminUnread.mockResolvedValue(2);
  service.getAdminThread.mockResolvedValue(makeThread());
  service.markAdminRead.mockResolvedValue({ readUpTo: 0, unread: 0 });
  service.getSupportNotice.mockResolvedValue({ text: "Atendemos de 9 a 18 h.", enabled: true, updatedAt: "2026-12-01T12:00:00.000Z", updatedBy: null });
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === "(pointer: fine)",
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  vi.restoreAllMocks();
  setVisibility("visible");
});

describe("Chat con restaurantes: la bandeja", () => {
  it("lista cada restaurante con su hora, su vista previa y su contador de sin leer", async () => {
    renderScreen();

    const list = await screen.findByLabelText("Restaurantes", { selector: "div" });
    const napoliRow = await within(list).findByRole("link", { name: /Pizzería Napoli/ });
    expect(napoliRow).toHaveAttribute("href", "/dashboard/chat?restaurante=5");
    expect(napoliRow).toHaveTextContent("11:43");
    expect(napoliRow).toHaveTextContent("¿Cuándo se acredita el pago?");
    expect(napoliRow).toHaveTextContent("3 sin leer");
    expect(within(napoliRow).getByTestId("online-dot")).toBeInTheDocument();

    const parrillaRow = within(list).getByRole("link", { name: /La Parrilla del Sur/ });
    expect(parrillaRow).toHaveTextContent("Vos: Ya lo vemos");
    expect(parrillaRow).not.toHaveTextContent("sin leer");
    expect(within(parrillaRow).queryByTestId("online-dot")).not.toBeInTheDocument();

    expect(within(list).getByRole("link", { name: /Sushi Kaze/ })).toHaveTextContent("Sin mensajes todavía");
  });

  it("el título y la bajada son los del chat con restaurantes", async () => {
    renderScreen();
    expect(await screen.findByRole("heading", { level: 1, name: "Chat con restaurantes" })).toBeInTheDocument();
    expect(
      screen.getByText("Las conversaciones con los restaurantes. Escribile a cualquiera de ellos, o respondé a quien te escribió.")
    ).toBeInTheDocument();
  });

  it("el encabezado trae el botón «Aviso para restaurantes» con su estado, y el aviso se pide una sola vez", async () => {
    renderScreen();

    const button = await screen.findByRole("button", { name: /Aviso para restaurantes/ });
    expect(await within(button).findByText("Activo")).toBeInTheDocument();
    expect(service.getSupportNotice).toHaveBeenCalledTimes(1);
  });

  it("sin restaurante elegido: 'Elegí un restaurante'", async () => {
    renderScreen();
    expect(await screen.findByText("Elegí un restaurante")).toBeInTheDocument();
  });

  it("la pestaña 'Sin leer (N)' muestra cuántas CONVERSACIONES tienen mensajes sin leer", async () => {
    renderScreen();
    expect(await screen.findByRole("button", { name: "Sin leer (2)" })).toBeInTheDocument();
  });

  it("la búsqueda espera 300 ms sin teclear antes de ir al servidor", async () => {
    renderScreen();
    await screen.findByText("Pizzería Napoli");
    service.getAdminInbox.mockClear();

    await userEvent.type(screen.getByRole("textbox", { name: "Buscar restaurante o dueño" }), "napoli");

    await waitFor(() => expect(service.getAdminInbox).toHaveBeenCalledWith(expect.objectContaining({ search: "napoli", tab: "all", page: 0 })));
    // not one request per keystroke
    expect(service.getAdminInbox.mock.calls.filter(([q]) => q.search && q.search !== "napoli")).toHaveLength(0);
  });

  it("una búsqueda sin resultados dice qué se buscó", async () => {
    renderScreen();
    await screen.findByText("Pizzería Napoli");
    service.getAdminInbox.mockResolvedValue(makeInboxPage([]));

    await userEvent.type(screen.getByRole("textbox", { name: "Buscar restaurante o dueño" }), "zzz");

    expect(await screen.findByText("Ningún restaurante coincide con «zzz».")).toBeInTheDocument();
  });

  it("cada pestaña pide su filtro, y sus vacíos tienen su texto", async () => {
    renderScreen();
    await screen.findByText("Pizzería Napoli");
    service.getAdminInbox.mockResolvedValue(makeInboxPage([]));

    await userEvent.click(screen.getByRole("button", { name: "Sin leer (2)" }));
    expect(await screen.findByText("No hay mensajes sin leer.")).toBeInTheDocument();
    expect(service.getAdminInbox).toHaveBeenLastCalledWith(expect.objectContaining({ tab: "unread" }));
    expect(screen.getByRole("button", { name: "Sin leer (2)" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(screen.getByRole("button", { name: "Todos" }));
    expect(await screen.findByText("Todavía no hay restaurantes.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Con mensajes" }));
    await waitFor(() => expect(service.getAdminInbox).toHaveBeenLastCalledWith(expect.objectContaining({ tab: "withMessages" })));
  });

  it("'Ver más restaurantes' agrega la página siguiente (de 30 en 30) y desaparece en la última", async () => {
    const first = Array.from({ length: 30 }, (_, i) =>
      makeInboxItem({ establishment: { id: 100 + i, name: `Local ${i}`, logoUrl: null, city: null }, lastMessage: null, lastMessageAt: null })
    );
    const second = [makeInboxItem({ establishment: { id: 200, name: "Local final", logoUrl: null, city: null }, lastMessage: null, lastMessageAt: null })];
    service.getAdminInbox
      .mockResolvedValueOnce(makeInboxPage(first, { number: 0, totalPages: 2, totalElements: 31 }))
      .mockResolvedValue(makeInboxPage(second, { number: 1, totalPages: 2, totalElements: 31 }));
    renderScreen();

    await userEvent.click(await screen.findByRole("button", { name: "Ver más restaurantes" }));

    expect(await screen.findByText("Local final")).toBeInTheDocument();
    expect(screen.getByText("Local 0")).toBeInTheDocument();
    expect(service.getAdminInbox).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
    expect(screen.queryByRole("button", { name: "Ver más restaurantes" })).not.toBeInTheDocument();
  });

  it("un restaurante que cambió de página mientras tanto no aparece dos veces", async () => {
    const dup = makeInboxItem({ establishment: { id: 100, name: "Repetido", logoUrl: null, city: null }, lastMessage: null, lastMessageAt: null });
    service.getAdminInbox
      .mockResolvedValueOnce(makeInboxPage([dup], { number: 0, totalPages: 2, totalElements: 2 }))
      .mockResolvedValue(makeInboxPage([dup], { number: 1, totalPages: 2, totalElements: 2 }));
    renderScreen();

    await userEvent.click(await screen.findByRole("button", { name: "Ver más restaurantes" }));

    await waitFor(() => expect(service.getAdminInbox).toHaveBeenCalledTimes(2));
    expect(screen.getAllByText("Repetido")).toHaveLength(1);
  });

  it("si la bandeja falla, ofrece Reintentar", async () => {
    service.getAdminInbox.mockRejectedValueOnce(makeAxiosError(500, "boom"));
    renderScreen();

    expect(await screen.findByText("No se pudieron cargar los restaurantes.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Pizzería Napoli")).toBeInTheDocument();
  });

  it("la fila del restaurante abierto está marcada", async () => {
    renderScreen("restaurante=5");
    const list = await screen.findByLabelText("Restaurantes", { selector: "div" });
    expect(await within(list).findByRole("link", { name: /Pizzería Napoli/ })).toHaveAttribute("aria-current", "true");
    expect(within(list).getByRole("link", { name: /Sushi Kaze/ })).not.toHaveAttribute("aria-current");
  });

  it("un ?restaurante= que no es un id no abre nada", async () => {
    renderScreen("restaurante=abc");
    expect(await screen.findByText("Elegí un restaurante")).toBeInTheDocument();
    expect(service.getAdminThread).not.toHaveBeenCalled();
  });
});

describe("Chat con restaurantes: el hilo", () => {
  const thread = (messages = [makeMessage({ id: 1 }), makeMine({ id: 2 })], overrides = {}) =>
    makeThread({ messages, establishment: { id: 5, name: "Pizzería Napoli", logoUrl: null, city: "Rosario" }, ...overrides });

  it("encabezado: nombre, presencia y 'dueño · email · teléfono', con el vínculo para volver en pantallas chicas", async () => {
    service.getAdminThread.mockResolvedValue(
      thread([], {
        presence: { online: false, lastSeenAt: new Date(2026, 10, 28, 9, 5).toISOString() },
      })
    );
    renderScreen("restaurante=5");

    expect(await screen.findByRole("heading", { level: 2, name: "Pizzería Napoli" })).toBeInTheDocument();
    expect(screen.getByText("últ. vez el 28/11/2026 a las 09:05")).toBeInTheDocument();
    expect(screen.getByText("Juan Pérez · juan@laparrilla.com · +54 11 5555-0101")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Todos los restaurantes" })).toHaveAttribute("href", "/dashboard/chat");
    expect(service.getAdminThread).toHaveBeenCalledWith(5);
  });

  it("en línea cuando la presencia lo dice", async () => {
    service.getAdminThread.mockResolvedValue(thread([], { presence: { online: true, lastSeenAt: null } }));
    renderScreen("restaurante=5");
    expect(await screen.findByText("en línea")).toBeInTheDocument();
  });

  it("hilo vacío: invita a escribir el primero", async () => {
    service.getAdminThread.mockResolvedValue(thread([]));
    renderScreen("restaurante=5");

    expect(await screen.findByText("Todavía no hablaste con este restaurante")).toBeInTheDocument();
    expect(screen.getByText("Escribile el primer mensaje: lo va a ver en su panel, en «Chat con OrderNow».")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Escribí un mensaje" })).toBeInTheDocument();
  });

  it("el hilo es un log con aria-live", async () => {
    renderScreen("restaurante=5");
    const log = await screen.findByRole("log", { name: "Mensajes" });
    expect(log).toHaveAttribute("aria-live", "polite");
  });

  it("un restaurante que no existe: lo dice, sin Reintentar", async () => {
    service.getAdminThread.mockRejectedValue(makeAxiosError(404, "Not found"));
    renderScreen("restaurante=999");

    expect(await screen.findByText("No se encontró ese restaurante.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  });

  it("avisa al resto de la app qué conversación está abierta, y lo olvida al cerrarla", async () => {
    service.getAdminThread.mockResolvedValue(thread([]));
    const { unmount } = renderScreen("restaurante=5");
    await screen.findByRole("heading", { level: 2, name: "Pizzería Napoli" });
    expect(useOpenThreadStore.getState().establishmentId).toBe(5);

    unmount();
    expect(useOpenThreadStore.getState().establishmentId).toBeNull();
  });

  it("enviar: llama a la API con el texto y el mensaje aparece al instante, sin esperar la relectura", async () => {
    service.getAdminThread.mockResolvedValue(thread([makeMessage({ id: 1 })]));
    service.sendAdminMessage.mockResolvedValue(makeMine({ id: 2, body: "Ya lo revisamos" }));
    renderScreen("restaurante=5");

    await userEvent.type(await screen.findByRole("textbox", { name: "Escribí un mensaje" }), "Ya lo revisamos{Enter}");

    await waitFor(() => expect(service.sendAdminMessage).toHaveBeenCalledWith(5, "Ya lo revisamos"));
    expect(await screen.findByText("Ya lo revisamos")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Escribí un mensaje" })).toHaveValue("");
  });

  it("si te pasás del límite de envíos: banner rojo con la espera, y el texto queda", async () => {
    service.getAdminThread.mockResolvedValue(thread([makeMessage({ id: 1 })]));
    const tooMany = makeAxiosError(429, "Too many requests");
    (tooMany.response as { headers: Record<string, string> }).headers = { "retry-after": "12" };
    service.sendAdminMessage.mockRejectedValue(tooMany);
    renderScreen("restaurante=5");

    await userEvent.type(await screen.findByRole("textbox", { name: "Escribí un mensaje" }), "uno más{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("Estás enviando mensajes muy rápido. Esperá 12 segundos y probá de nuevo.");
    expect(screen.getByRole("textbox", { name: "Escribí un mensaje" })).toHaveValue("uno más");

    await userEvent.type(screen.getByRole("textbox", { name: "Escribí un mensaje" }), "!");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("editar: el texto sube al cuadro, se guarda con PATCH y la burbuja queda 'Editado'", async () => {
    service.getAdminThread.mockResolvedValue(thread([makeMine({ id: 2, body: "Ya lo vemoss" })]));
    service.editSupportMessage.mockResolvedValue(makeMine({ id: 2, body: "Ya lo vemos", editedAt: "2026-12-01T12:05:00Z" }));
    renderScreen("restaurante=5");

    await userEvent.click(await screen.findByRole("button", { name: "Editar mensaje" }));
    expect(screen.getByText("Editando el mensaje")).toBeInTheDocument();
    const box = screen.getByRole("textbox", { name: "Escribí un mensaje" });
    expect(box).toHaveValue("Ya lo vemoss");

    await userEvent.clear(box);
    await userEvent.type(box, "Ya lo vemos{Enter}");

    await waitFor(() => expect(service.editSupportMessage).toHaveBeenCalledWith(2, "Ya lo vemos"));
    expect(await screen.findByText("Editado")).toBeInTheDocument();
    expect(screen.queryByText("Editando el mensaje")).not.toBeInTheDocument();
    expect(box).toHaveValue("");
  });

  it("una edición fuera de plazo muestra el mensaje de la API y la edición sigue abierta", async () => {
    service.getAdminThread.mockResolvedValue(thread([makeMine({ id: 2, body: "hola" })]));
    service.editSupportMessage.mockRejectedValue(makeAxiosError(409, "Ya pasó el tiempo para editar este mensaje (15 minutos)."));
    renderScreen("restaurante=5");

    await userEvent.click(await screen.findByRole("button", { name: "Editar mensaje" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Escribí un mensaje" }), " mundo{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("Ya pasó el tiempo para editar este mensaje (15 minutos).");
    expect(screen.getByText("Editando el mensaje")).toBeInTheDocument();
  });

  it("eliminar: confirmación en línea, DELETE, y la burbuja queda como 'Eliminaste este mensaje'", async () => {
    service.getAdminThread.mockResolvedValue(thread([makeMine({ id: 2, body: "mensaje por error" })]));
    service.deleteSupportMessage.mockResolvedValue(
      makeMine({ id: 2, body: null, deletedAt: "2026-12-01T12:10:00Z", canEdit: false, canDelete: false })
    );
    renderScreen("restaurante=5");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar mensaje" }));
    expect(screen.getByText("¿Eliminar para todos?")).toBeInTheDocument();
    expect(service.deleteSupportMessage).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(service.deleteSupportMessage).toHaveBeenCalledWith(2));
    expect(await screen.findByText("Eliminaste este mensaje")).toBeInTheDocument();
    expect(screen.queryByText("mensaje por error")).not.toBeInTheDocument();
    expect(screen.queryByText("¿Eliminar para todos?")).not.toBeInTheDocument();
  });

  it("el foco va a 'Cancelar' al pedir la confirmación y vuelve al tacho al cancelar (nunca se pierde en la página)", async () => {
    service.getAdminThread.mockResolvedValue(thread([makeMine({ id: 2, body: "queda" })]));
    renderScreen("restaurante=5");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar mensaje" }));
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    expect(service.deleteSupportMessage).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Eliminar mensaje" })).toHaveFocus();
  });

  it("una relectura que falla con el hilo en pantalla NO lo reemplaza por el error: sigue el hilo", async () => {
    service.getAdminThread.mockResolvedValue(thread([makeMessage({ id: 1, body: "sigo acá" })]));
    const { client } = renderScreen("restaurante=5");
    await screen.findByText("sigo acá");

    service.getAdminThread.mockRejectedValue(makeAxiosError(500, "boom"));
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["support-chat", "thread", 5] });
      await new Promise((resolve) => setTimeout(resolve, 5));
    });

    expect(screen.getByText("sigo acá")).toBeInTheDocument();
    expect(screen.queryByText("No se pudo cargar la conversación.")).not.toBeInTheDocument();
  });

  it("cancelar la confirmación no elimina nada", async () => {
    service.getAdminThread.mockResolvedValue(thread([makeMine({ id: 2, body: "queda" })]));
    renderScreen("restaurante=5");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar mensaje" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(service.deleteSupportMessage).not.toHaveBeenCalled();
    expect(screen.getByText("queda")).toBeInTheDocument();
    expect(screen.queryByText("¿Eliminar para todos?")).not.toBeInTheDocument();
  });

  it("'Ver mensajes anteriores' pide la ventana de antes del más viejo cargado y la pone arriba", async () => {
    service.getAdminThread.mockImplementation(async (_id: number, before?: number) =>
      before === undefined
        ? thread([makeMessage({ id: 41, body: "reciente" })], { hasMore: true })
        : thread([makeMessage({ id: 3, body: "antiguo" })], { hasMore: false })
    );
    renderScreen("restaurante=5");

    await userEvent.click(await screen.findByRole("button", { name: "Ver mensajes anteriores" }));

    await waitFor(() => expect(service.getAdminThread).toHaveBeenCalledWith(5, 41));
    const texts = (await screen.findAllByText(/reciente|antiguo/)).map((node) => node.textContent);
    expect(texts).toEqual(["antiguo", "reciente"]);
    expect(screen.queryByRole("button", { name: "Ver mensajes anteriores" })).not.toBeInTheDocument();
  });

  it("las lecturas de después (sondeo, eventos) piden SOLO la ventana más nueva: las anteriores ya cargadas no se vuelven a leer ni se pierden", async () => {
    service.getAdminThread.mockImplementation(async (_id: number, before?: number) =>
      before === undefined
        ? thread([makeMessage({ id: 41, body: "reciente" }), makeMessage({ id: 42, body: "último" })], { hasMore: true })
        : thread([makeMessage({ id: 3, body: "antiguo" })], { hasMore: false })
    );
    const { client } = renderScreen("restaurante=5");
    await userEvent.click(await screen.findByRole("button", { name: "Ver mensajes anteriores" }));
    await screen.findByText("antiguo");
    service.getAdminThread.mockClear();

    service.getAdminThread.mockImplementation(async () =>
      thread([makeMessage({ id: 41, body: "reciente" }), makeMessage({ id: 42, body: "último" }), makeMessage({ id: 43, body: "recién llegado" })], { hasMore: true })
    );
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["support-chat", "thread", 5] });
    });
    await screen.findByText("recién llegado");

    expect(service.getAdminThread).toHaveBeenCalledTimes(1);
    expect(service.getAdminThread).toHaveBeenCalledWith(5);
    expect(screen.getByText("antiguo")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver mensajes anteriores" })).not.toBeInTheDocument();
  });

  it("mientras las lecturas del hilo FALLAN el sondeo se espacia a 30 s (no 4 s): una sesión rota no se martilla", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
    try {
      service.getAdminThread.mockResolvedValueOnce(thread([makeMessage({ id: 1 })])).mockRejectedValue(makeAxiosError(500, "boom"));
      renderScreen("restaurante=5");
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(service.getAdminThread).toHaveBeenCalledTimes(1);

      // 4 s later: the first poll fails
      await act(() => vi.advanceTimersByTimeAsync(4_000));
      expect(service.getAdminThread).toHaveBeenCalledTimes(2);

      // the next one is NOT 4 s later
      await act(() => vi.advanceTimersByTimeAsync(20_000));
      expect(service.getAdminThread).toHaveBeenCalledTimes(2);
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(service.getAdminThread).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("si falla la lectura de los mensajes anteriores lo dice en el banner y el botón sigue ahí para reintentar", async () => {
    service.getAdminThread.mockImplementation(async (_id: number, before?: number) => {
      if (before === undefined) return thread([makeMessage({ id: 41, body: "reciente" })], { hasMore: true });
      throw makeAxiosError(500, "boom");
    });
    renderScreen("restaurante=5");

    await userEvent.click(await screen.findByRole("button", { name: "Ver mensajes anteriores" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Ocurrió un error en el servidor");
    expect(screen.getByRole("button", { name: "Ver mensajes anteriores" })).toBeEnabled();
  });

  it("separador de día 'Hoy' y hora en 24 h", async () => {
    service.getAdminThread.mockResolvedValue(thread([makeMessage({ id: 1, createdAt: todayAt(9, 5) })]));
    renderScreen("restaurante=5");

    const log = await screen.findByRole("log", { name: "Mensajes" });
    expect(await within(log).findByText("Hoy")).toBeInTheDocument();
    expect(within(log).getByText("09:05")).toBeInTheDocument();
  });
});

describe("Chat con restaurantes: marcar como leído", () => {
  const unreadThread = () =>
    makeThread({
      messages: [makeMessage({ id: 7 }), makeMine({ id: 8 }), makeMessage({ id: 9 })],
      establishment: { id: 5, name: "Pizzería Napoli", logoUrl: null, city: null },
      readUpTo: 0,
    });

  it("con la pestaña visible, la ventana enfocada y el hilo al final: marca hasta el id más alto del restaurante, UNA vez", async () => {
    service.getAdminThread.mockResolvedValue(unreadThread());
    const { client } = renderScreen("restaurante=5");

    await waitFor(() => expect(service.markAdminRead).toHaveBeenCalledWith(5, 9));
    expect(service.markAdminRead).toHaveBeenCalledTimes(1);

    // a re-read with the same highest id does not call it again
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["support-chat", "thread", 5] });
    });
    expect(service.markAdminRead).toHaveBeenCalledTimes(1);
  });

  it("si el servidor ya tiene el puntero al día no vuelve a marcar", async () => {
    service.getAdminThread.mockResolvedValue({ ...unreadThread(), readUpTo: 9 });
    renderScreen("restaurante=5");

    await screen.findByRole("log", { name: "Mensajes" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(service.markAdminRead).not.toHaveBeenCalled();
  });

  it("con la pestaña oculta no marca; al volver a verse, sí", async () => {
    setVisibility("hidden");
    service.getAdminThread.mockResolvedValue(unreadThread());
    renderScreen("restaurante=5");

    await screen.findByRole("log", { name: "Mensajes" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(service.markAdminRead).not.toHaveBeenCalled();

    setVisibility("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(service.markAdminRead).toHaveBeenCalledWith(5, 9));
  });

  it("con la ventana sin foco no marca; al enfocarla, sí", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    service.getAdminThread.mockResolvedValue(unreadThread());
    renderScreen("restaurante=5");

    await screen.findByRole("log", { name: "Mensajes" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(service.markAdminRead).not.toHaveBeenCalled();

    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(service.markAdminRead).toHaveBeenCalledWith(5, 9));
  });

  it("con el hilo scrolleado hacia arriba (a más de 80 px del final) no marca ni te baja de golpe: muestra 'Mensajes nuevos'; al volver al final, marca", async () => {
    service.getAdminThread.mockResolvedValue(unreadThread());
    const { client } = renderScreen("restaurante=5");
    const log = await screen.findByRole("log", { name: "Mensajes" });
    await waitFor(() => expect(service.markAdminRead).toHaveBeenCalledWith(5, 9));
    service.markAdminRead.mockClear();

    // the admin scrolls up to read something old...
    Object.defineProperty(log, "scrollHeight", { configurable: true, value: 2000 });
    Object.defineProperty(log, "clientHeight", { configurable: true, value: 400 });
    log.scrollTop = 100;
    fireEvent.scroll(log);

    // ...and the restaurant writes again
    service.getAdminThread.mockResolvedValue({
      ...unreadThread(),
      messages: [...unreadThread().messages, makeMessage({ id: 10, body: "otro mensaje" })],
    });
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["support-chat", "thread", 5] });
    });
    await screen.findByText("otro mensaje");

    expect(log.scrollTop).toBe(100);
    expect(service.markAdminRead).not.toHaveBeenCalled();
    const pill = screen.getByRole("button", { name: "Mensajes nuevos" });

    // back at the end of the list (within 80 px): it is read
    log.scrollTop = 1560;
    fireEvent.scroll(log);
    await waitFor(() => expect(service.markAdminRead).toHaveBeenCalledWith(5, 10));
    expect(pill).not.toBeInTheDocument();
  });

  it("si estás al final, un mensaje nuevo te sigue (el hilo baja) y no aparece el aviso", async () => {
    service.getAdminThread.mockResolvedValue(unreadThread());
    const { client } = renderScreen("restaurante=5");
    const log = await screen.findByRole("log", { name: "Mensajes" });
    Object.defineProperty(log, "scrollHeight", { configurable: true, value: 2000 });
    Object.defineProperty(log, "clientHeight", { configurable: true, value: 400 });

    service.getAdminThread.mockResolvedValue({
      ...unreadThread(),
      messages: [...unreadThread().messages, makeMessage({ id: 10, body: "otro mensaje" })],
    });
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["support-chat", "thread", 5] });
    });
    await screen.findByText("otro mensaje");

    expect(log.scrollTop).toBe(2000);
    expect(screen.queryByRole("button", { name: "Mensajes nuevos" })).not.toBeInTheDocument();
  });

  it("mientras no hay respuesta para este hilo no marca nada", async () => {
    service.getAdminThread.mockReturnValue(new Promise(() => undefined));
    renderScreen("restaurante=5");

    await screen.findByTestId("thread-skeleton");
    expect(service.markAdminRead).not.toHaveBeenCalled();
  });

  it("enviar NO marca por sí mismo: sin mensajes nuevos del restaurante no se llama a la API de lectura", async () => {
    service.getAdminThread.mockResolvedValue(makeThread({ messages: [makeMine({ id: 3 })], establishment: { id: 5, name: "Pizzería Napoli", logoUrl: null, city: null } }));
    service.sendAdminMessage.mockResolvedValue(makeMine({ id: 4, body: "chau" }));
    renderScreen("restaurante=5");

    await userEvent.type(await screen.findByRole("textbox", { name: "Escribí un mensaje" }), "chau{Enter}");
    await screen.findByText("chau");

    expect(service.markAdminRead).not.toHaveBeenCalled();
  });
});
