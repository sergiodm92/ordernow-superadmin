import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los popovers de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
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
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { NotificationBell } from "@/modules/notifications/components/NotificationBell";
import { makeNotification, makeNotificationPage } from "../../helpers/notifications";

const renderBell = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NotificationBell />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  service.getUnreadCount.mockResolvedValue(0);
  service.getNotifications.mockResolvedValue(makeNotificationPage([]));
  service.markAsRead.mockResolvedValue(undefined);
  service.markAllAsRead.mockResolvedValue(undefined);
});

describe("NotificationBell: el contador", () => {
  it("sin notificaciones sin leer no dibuja contador", async () => {
    renderBell();

    expect(await screen.findByRole("button", { name: "Notificaciones" })).toBeInTheDocument();
    await waitFor(() => expect(service.getUnreadCount).toHaveBeenCalled());
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("muestra el contador real del backend y lo dice en el nombre accesible del botón", async () => {
    service.getUnreadCount.mockResolvedValue(7);
    renderBell();

    const bell = await screen.findByRole("button", { name: "Notificaciones, 7 sin leer" });
    expect(bell).toHaveTextContent("7");
  });

  it("de 100 en adelante dice 99+", async () => {
    service.getUnreadCount.mockResolvedValue(140);
    renderBell();

    expect(await screen.findByRole("button", { name: "Notificaciones, 140 sin leer" })).toHaveTextContent("99+");
  });

  it("si el backend rechaza el contador la campana igual funciona, sin contador", async () => {
    service.getUnreadCount.mockRejectedValue(new Error("forbidden"));
    renderBell();

    expect(await screen.findByRole("button", { name: "Notificaciones" })).toBeInTheDocument();
  });
});

describe("NotificationBell: el popover", () => {
  it("abre la bandeja con las notificaciones, marca una como leída y ofrece ir a la página", async () => {
    // The backend says "1 unread" until the notification is read, then "0 unread" and the row as read
    service.getUnreadCount.mockResolvedValue(1);
    service.getNotifications.mockResolvedValue(
      makeNotificationPage([makeNotification({ id: "n1", title: "Mantenimiento programado" })])
    );
    service.markAsRead.mockImplementation(async () => {
      service.getUnreadCount.mockResolvedValue(0);
      service.getNotifications.mockResolvedValue(
        makeNotificationPage([makeNotification({ id: "n1", title: "Mantenimiento programado", isRead: true })])
      );
    });
    const ui = renderBell();

    await ui.click(await screen.findByRole("button", { name: "Notificaciones, 1 sin leer" }));

    expect(await screen.findByText("Mantenimiento programado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver todas las notificaciones" })).toHaveAttribute("href", "/dashboard/notifications");

    await ui.click(screen.getByRole("button", { name: "Marcar como leída: Mantenimiento programado" }));

    await waitFor(() => expect(service.markAsRead).toHaveBeenCalledWith("n1"));
    // El contador baja y la fila deja de ofrecer "Marcar como leída"
    expect(await screen.findByRole("button", { name: "Notificaciones" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Marcar como leída:/ })).not.toBeInTheDocument();
  });

  it("'Marcar todas como leídas' llama al backend y se desactiva sin notificaciones sin leer", async () => {
    service.getUnreadCount.mockResolvedValue(2);
    service.getNotifications.mockResolvedValue(makeNotificationPage([makeNotification({ id: "n1" }), makeNotification({ id: "n2" })]));
    service.markAllAsRead.mockImplementation(async () => {
      service.getUnreadCount.mockResolvedValue(0);
    });
    const ui = renderBell();

    await ui.click(await screen.findByRole("button", { name: "Notificaciones, 2 sin leer" }));
    await ui.click(await screen.findByRole("button", { name: "Marcar todas como leídas" }));

    await waitFor(() => expect(service.markAllAsRead).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Marcar todas como leídas" })).toBeDisabled());
  });

  it("si la bandeja no carga ofrece Reintentar", async () => {
    service.getNotifications.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(
      makeNotificationPage([makeNotification({ title: "Ya cargó" })])
    );
    const ui = renderBell();

    await ui.click(await screen.findByRole("button", { name: "Notificaciones" }));
    expect(await screen.findByText("No se pudieron cargar las notificaciones.")).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Ya cargó")).toBeInTheDocument();
  });

  it("sin notificaciones dice 'Sin notificaciones'", async () => {
    const ui = renderBell();

    await ui.click(await screen.findByRole("button", { name: "Notificaciones" }));

    expect(await screen.findByText("Sin notificaciones")).toBeInTheDocument();
  });
});
