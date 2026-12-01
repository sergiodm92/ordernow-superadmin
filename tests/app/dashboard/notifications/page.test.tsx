import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  getUnreadCount: vi.fn(),
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  createNotification: vi.fn(),
}));
vi.mock("@/modules/notifications/services/notificationService", () => service);
vi.mock("@/modules/admin/services/establishmentService", () => ({ getEstablishmentsService: vi.fn().mockResolvedValue([]) }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import NotificationsPage from "@/app/(dashboard)/dashboard/notifications/page";
import { makeNotification, makeNotificationPage } from "../../../helpers/notifications";

const unread = makeNotification({ id: "n-unread", title: "Mantenimiento programado", body: "Mañana de 3 a 4 AM." });
const read = makeNotification({
  id: "n-read",
  title: "Bienvenido",
  body: "Gracias por sumarte.",
  isRead: true,
  readAt: "2026-01-01T00:00:00.000Z",
  senderName: null,
  kind: "INGREDIENT_LOW",
  type: "ESTABLISHMENT",
  establishmentName: "La Parrilla",
});

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NotificationsPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  service.getUnreadCount.mockResolvedValue(1);
  service.getNotifications.mockResolvedValue(makeNotificationPage([unread, read]));
  service.markAsRead.mockResolvedValue(undefined);
  service.markAllAsRead.mockResolvedValue(undefined);
});

describe("NotificationsPage: listado", () => {
  it("dibuja el encabezado con 'Nueva notificación' arriba a la derecha y las notificaciones", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Notificaciones" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nueva notificación" })).toBeInTheDocument();
    expect(await screen.findByText("Mantenimiento programado")).toBeInTheDocument();
    expect(screen.getByText("Bienvenido")).toBeInTheDocument();
    expect(screen.getByText("La Parrilla", { exact: false })).toBeInTheDocument();
  });

  it("el subtítulo dice cuántas hay sin leer (el contador real del backend)", async () => {
    renderPage();

    expect(await screen.findByText("Tienes 1 notificación sin leer.")).toBeInTheDocument();
  });

  it("sin notificaciones sin leer dice que está al día y desactiva 'Marcar todas como leídas'", async () => {
    service.getUnreadCount.mockResolvedValue(0);
    renderPage();

    expect(await screen.findByText("Estás al día: no tienes notificaciones sin leer.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marcar todas como leídas" })).toBeDisabled();
  });

  it("solo las no leídas ofrecen 'Marcar como leída' y avisan 'Sin leer' a quien usa lector de pantalla", async () => {
    renderPage();

    await screen.findByText("Mantenimiento programado");
    expect(screen.getByRole("button", { name: "Marcar como leída: Mantenimiento programado" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Marcar como leída: Bienvenido" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Sin leer")).toHaveLength(1);
  });

  it("sin notificaciones muestra el estado vacío", async () => {
    service.getNotifications.mockResolvedValue(makeNotificationPage([]));
    renderPage();

    expect(await screen.findByText("Sin notificaciones")).toBeInTheDocument();
  });

  it("si no carga muestra el error con Reintentar, que vuelve a pedir", async () => {
    service.getNotifications.mockRejectedValueOnce(new Error("boom"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar las notificaciones.")).toBeInTheDocument();
    service.getNotifications.mockResolvedValue(makeNotificationPage([unread]));
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Mantenimiento programado")).toBeInTheDocument();
  });
});

describe("NotificationsPage: nueva notificación", () => {
  it("el botón del encabezado abre el diálogo con las dos audiencias a la vista, la de todos los restaurantes elegida", async () => {
    const ui = renderPage();

    await ui.click(screen.getByRole("button", { name: "Nueva notificación" }));

    const dialog = await screen.findByRole("dialog", { name: "Nueva notificación" });
    expect(within(dialog).getByRole("radiogroup", { name: "Destinatarios" })).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "Todos los restaurantes" })).toBeChecked();
    expect(within(dialog).getByRole("radio", { name: "Un restaurante" })).not.toBeChecked();
  });
});

describe("NotificationsPage: marcar como leída", () => {
  it("el botón de la fila llama al backend con el id y la fila deja de estar sin leer", async () => {
    service.markAsRead.mockImplementation(async () => {
      service.getUnreadCount.mockResolvedValue(0);
      service.getNotifications.mockResolvedValue(makeNotificationPage([{ ...unread, isRead: true }, read]));
    });
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Marcar como leída: Mantenimiento programado" }));

    await waitFor(() => expect(service.markAsRead).toHaveBeenCalledWith("n-unread"));
    expect(service.markAsRead).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("button", { name: /Marcar como leída:/ })).not.toBeInTheDocument());
    expect(await screen.findByText("Estás al día: no tienes notificaciones sin leer.")).toBeInTheDocument();
  });

  it("tocar la fila también la marca, una sola vez", async () => {
    const ui = renderPage();

    await ui.click(await screen.findByText("Mañana de 3 a 4 AM."));

    await waitFor(() => expect(service.markAsRead).toHaveBeenCalledWith("n-unread"));
    expect(service.markAsRead).toHaveBeenCalledTimes(1);
  });

  it("tocar una fila ya leída no llama al backend", async () => {
    const ui = renderPage();

    await ui.click(await screen.findByText("Gracias por sumarte."));

    expect(service.markAsRead).not.toHaveBeenCalled();
  });

  it("'Marcar todas como leídas' llama al backend una vez", async () => {
    service.markAllAsRead.mockImplementation(async () => {
      service.getUnreadCount.mockResolvedValue(0);
      service.getNotifications.mockResolvedValue(makeNotificationPage([{ ...unread, isRead: true }, read]));
    });
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Marcar todas como leídas" }));

    await waitFor(() => expect(service.markAllAsRead).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Marcar como leída:/ })).not.toBeInTheDocument());
  });

  it("si el backend falla al marcar, avisa en español", async () => {
    service.markAsRead.mockRejectedValue(new Error("boom"));
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Marcar como leída: Mantenimiento programado" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No se pudo marcar la notificación como leída."));
  });
});

describe("NotificationsPage: paginación", () => {
  it("con una sola página no dibuja el paginador", async () => {
    renderPage();

    await screen.findByText("Mantenimiento programado");
    expect(screen.queryByRole("navigation", { name: "Paginación" })).not.toBeInTheDocument();
  });

  it("pide la página 0 al abrir y la 1 al pasar a la siguiente (0-based, como el backend)", async () => {
    service.getNotifications.mockImplementation(async (page: number) =>
      makeNotificationPage([makeNotification({ id: `n-${page}`, title: `Aviso de la página ${page + 1}` })], {
        number: page,
        totalPages: 3,
      })
    );
    const ui = renderPage();

    expect(await screen.findByText("Aviso de la página 1")).toBeInTheDocument();
    expect(service.getNotifications).toHaveBeenCalledWith(0, 10);
    const pager = screen.getByRole("navigation", { name: "Paginación" });
    expect(within(pager).getByText("Página 1 de 3")).toBeInTheDocument();
    expect(within(pager).getByRole("button", { name: "Anterior" })).toBeDisabled();

    await ui.click(within(pager).getByRole("button", { name: "Siguiente" }));

    expect(await screen.findByText("Aviso de la página 2")).toBeInTheDocument();
    expect(service.getNotifications).toHaveBeenLastCalledWith(1, 10);
    expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
  });
});
