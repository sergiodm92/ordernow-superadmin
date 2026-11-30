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

const establishmentsService = vi.hoisted(() => ({ getEstablishmentsService: vi.fn() }));
vi.mock("@/modules/admin/services/establishmentService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/establishmentService")>()),
  ...establishmentsService,
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { CreateNotificationDialog } from "@/modules/notifications/components/CreateNotificationDialog";
import type { IEstablishment } from "@/modules/admin/types/establishment";
import { makeAxiosError } from "../../helpers/rbac";

const establishment = (id: number, name: string, city: string) => ({ id, name, city }) as IEstablishment;

const renderDialog = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CreateNotificationDialog />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const openDialog = async (ui: ReturnType<typeof userEvent.setup>) => {
  await ui.click(screen.getByRole("button", { name: "Nueva notificación" }));
  return screen.findByRole("dialog");
};

const write = async (ui: ReturnType<typeof userEvent.setup>, title: string, body: string) => {
  await ui.type(screen.getByLabelText("Título"), title);
  await ui.type(screen.getByLabelText("Mensaje"), body);
};

const chooseAudience = async (ui: ReturnType<typeof userEvent.setup>, name: string) => {
  await ui.click(screen.getByRole("combobox", { name: "Destinatarios" }));
  await ui.click(await screen.findByRole("option", { name }));
};

beforeEach(() => {
  vi.clearAllMocks();
  service.createNotification.mockResolvedValue(undefined);
  establishmentsService.getEstablishmentsService.mockResolvedValue([
    establishment(12, "La Parrilla de Juan", "La Plata"),
    establishment(7, "Almacén Central", "Rosario"),
  ]);
});

describe("CreateNotificationDialog: a toda la plataforma", () => {
  it("manda exactamente title, body y type PLATFORM, sin establishmentId (el backend rechaza claves de más)", async () => {
    const ui = renderDialog();
    await openDialog(ui);

    await write(ui, "  Mantenimiento  ", "Mañana a las 3 AM.");
    await ui.click(screen.getByRole("button", { name: "Enviar notificación" }));

    await waitFor(() => expect(service.createNotification).toHaveBeenCalledTimes(1));
    const payload = service.createNotification.mock.calls[0][0];
    expect(payload).toEqual({ title: "Mantenimiento", body: "Mañana a las 3 AM.", type: "PLATFORM" });
    expect(Object.keys(payload)).not.toContain("establishmentId");
    expect(toast.success).toHaveBeenCalledWith("Notificación enviada");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("explica a quién le llega y no pide ningún id", async () => {
    const ui = renderDialog();
    const dialog = await openDialog(ui);

    expect(within(dialog).getByText(/todos los dueños de restaurantes/i)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/establecimiento/i)).not.toBeInTheDocument();
    expect(establishmentsService.getEstablishmentsService).not.toHaveBeenCalled();
  });

  it("exige título y mensaje, avisa debajo de cada campo y no llama al backend", async () => {
    const ui = renderDialog();
    await openDialog(ui);

    await ui.click(screen.getByRole("button", { name: "Enviar notificación" }));

    expect(await screen.findByText("El título es obligatorio")).toBeInTheDocument();
    expect(screen.getByText("El mensaje es obligatorio")).toBeInTheDocument();
    expect(service.createNotification).not.toHaveBeenCalled();
  });

  it("un título hecho solo de espacios cuenta como vacío", async () => {
    const ui = renderDialog();
    await openDialog(ui);

    await write(ui, "   ", "Hola");
    await ui.click(screen.getByRole("button", { name: "Enviar notificación" }));

    expect(await screen.findByText("El título es obligatorio")).toBeInTheDocument();
    expect(service.createNotification).not.toHaveBeenCalled();
  });

  it("limita el título a 150 y el mensaje a 1000 caracteres", async () => {
    const ui = renderDialog();
    await openDialog(ui);

    expect(screen.getByLabelText("Título")).toHaveAttribute("maxlength", "150");
    expect(screen.getByLabelText("Mensaje")).toHaveAttribute("maxlength", "1000");
    await ui.type(screen.getByLabelText("Mensaje"), "hola");
    expect(screen.getByText("4/1000")).toBeInTheDocument();
  });
});

describe("CreateNotificationDialog: a un establecimiento", () => {
  it("cambia el texto: le llega al dueño y al personal de ese establecimiento", async () => {
    const ui = renderDialog();
    const dialog = await openDialog(ui);

    await chooseAudience(ui, "Un establecimiento");

    expect(within(dialog).getByText(/dueño y al personal activo del establecimiento elegido/i)).toBeInTheDocument();
  });

  it("ofrece una lista de establecimientos (por nombre y ciudad) en vez de pedir un id", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un establecimiento");

    const select = await screen.findByRole("combobox", { name: "Establecimiento" });
    await waitFor(() => expect(select).not.toBeDisabled());
    expect(screen.queryByPlaceholderText(/id/i)).not.toBeInTheDocument();
    await ui.click(select);

    const options = (await screen.findAllByRole("option")).map((option) => option.textContent);
    expect(options).toEqual(["Almacén Central · Rosario", "La Parrilla de Juan · La Plata"]);
  });

  it("manda establishmentId como número y type ESTABLISHMENT", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un establecimiento");

    const select = await screen.findByRole("combobox", { name: "Establecimiento" });
    await waitFor(() => expect(select).not.toBeDisabled());
    await ui.click(select);
    await ui.click(await screen.findByRole("option", { name: "La Parrilla de Juan · La Plata" }));
    await write(ui, "Corte de luz", "Hoy cerramos a las 22.");
    await ui.click(screen.getByRole("button", { name: "Enviar notificación" }));

    await waitFor(() => expect(service.createNotification).toHaveBeenCalledTimes(1));
    expect(service.createNotification).toHaveBeenCalledWith({
      title: "Corte de luz",
      body: "Hoy cerramos a las 22.",
      type: "ESTABLISHMENT",
      establishmentId: 12,
    });
  });

  it("exige elegir el establecimiento", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un establecimiento");
    await write(ui, "Aviso", "Texto");

    await ui.click(screen.getByRole("button", { name: "Enviar notificación" }));

    // "Elige un establecimiento" is also the select's placeholder: the error is the one announced as an alert
    expect(await screen.findByRole("alert")).toHaveTextContent("Elige un establecimiento");
    expect(service.createNotification).not.toHaveBeenCalled();
  });

  it("si la lista de establecimientos no carga lo dice y deja reintentar", async () => {
    establishmentsService.getEstablishmentsService.mockRejectedValueOnce(new Error("boom"));
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un establecimiento");

    expect(await screen.findByText(/No se pudo cargar la lista de establecimientos/)).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    await waitFor(() => expect(establishmentsService.getEstablishmentsService).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(/No se pudo cargar la lista/)).not.toBeInTheDocument());
  });

  it("volver a 'todos los dueños' no manda el establecimiento que había elegido", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un establecimiento");
    const select = await screen.findByRole("combobox", { name: "Establecimiento" });
    await waitFor(() => expect(select).not.toBeDisabled());
    await ui.click(select);
    await ui.click(await screen.findByRole("option", { name: "Almacén Central · Rosario" }));
    await chooseAudience(ui, "Todos los dueños de la plataforma");
    await write(ui, "Aviso", "Texto");

    await ui.click(screen.getByRole("button", { name: "Enviar notificación" }));

    await waitFor(() => expect(service.createNotification).toHaveBeenCalledTimes(1));
    expect(service.createNotification).toHaveBeenCalledWith({ title: "Aviso", body: "Texto", type: "PLATFORM" });
  });
});

describe("CreateNotificationDialog: si el envío falla", () => {
  it.each([
    [403, "No tienes permiso para enviar esta notificación."],
    [404, "El establecimiento elegido ya no existe."],
    [500, "No se pudo enviar la notificación. Intenta nuevamente."],
  ])("%s: avisa en español y el diálogo sigue abierto con lo escrito", async (status, message) => {
    service.createNotification.mockRejectedValue(makeAxiosError(status, "backend text in English"));
    const ui = renderDialog();
    await openDialog(ui);
    await write(ui, "Aviso", "Texto");

    await ui.click(screen.getByRole("button", { name: "Enviar notificación" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveValue("Aviso");
    expect(screen.getByRole("button", { name: "Enviar notificación" })).toBeEnabled();
  });

  it("sin respuesta del servidor avisa que no hay conexión", async () => {
    service.createNotification.mockRejectedValue(new Error("Network Error"));
    const ui = renderDialog();
    await openDialog(ui);
    await write(ui, "Aviso", "Texto");

    await ui.click(screen.getByRole("button", { name: "Enviar notificación" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.")
    );
  });
});

describe("CreateNotificationDialog: al cerrar", () => {
  it("descarta lo escrito: al volver a abrirlo está vacío", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await write(ui, "Borrador", "Texto");

    await ui.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await openDialog(ui);

    expect(screen.getByLabelText("Título")).toHaveValue("");
    expect(screen.getByLabelText("Mensaje")).toHaveValue("");
  });
});
