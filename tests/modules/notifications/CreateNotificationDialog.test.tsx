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
  await ui.click(screen.getByRole("radio", { name }));
};

const submit = (ui: ReturnType<typeof userEvent.setup>) => ui.click(screen.getByRole("button", { name: "Enviar notificación" }));

/** Picks an establishment in the (already revealed) picker. */
const chooseEstablishment = async (ui: ReturnType<typeof userEvent.setup>, name: string) => {
  const select = await screen.findByRole("combobox", { name: "Establecimiento" });
  await waitFor(() => expect(select).not.toBeDisabled());
  await ui.click(select);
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

describe("CreateNotificationDialog: los destinatarios", () => {
  it("muestra las dos opciones sin abrir nada y 'Todos los restaurantes' viene elegida", async () => {
    const ui = renderDialog();
    const dialog = await openDialog(ui);

    const group = within(dialog).getByRole("radiogroup", { name: "Destinatarios" });
    const all = within(group).getByRole("radio", { name: "Todos los restaurantes" });
    const one = within(group).getByRole("radio", { name: "Un restaurante" });
    expect(within(group).getAllByRole("radio")).toHaveLength(2);
    expect(all).toBeChecked();
    expect(all).toHaveAttribute("aria-checked", "true");
    expect(one).not.toBeChecked();
    expect(one).toHaveAttribute("aria-checked", "false");
    // It is no longer a closed select that hides the other choice
    expect(within(dialog).queryByRole("combobox", { name: "Destinatarios" })).not.toBeInTheDocument();
  });

  it("cada opción dice a quién le llega: la masiva, solo al dueño y no al personal", async () => {
    const ui = renderDialog();
    const dialog = await openDialog(ui);

    expect(within(dialog).getByRole("radio", { name: "Todos los restaurantes" })).toHaveAccessibleDescription(
      "Le llega al dueño de cada restaurante de la plataforma, no a su personal. Solo un superadministrador puede enviarla."
    );
    expect(within(dialog).getByRole("radio", { name: "Un restaurante" })).toHaveAccessibleDescription(
      "Le llega al dueño y al personal activo del restaurante elegido. Nadie fuera de él la recibe."
    );
  });

  it("elegir 'Un restaurante' muestra el selector de establecimiento; volver a 'Todos' lo oculta", async () => {
    const ui = renderDialog();
    const dialog = await openDialog(ui);
    expect(within(dialog).queryByRole("combobox", { name: "Establecimiento" })).not.toBeInTheDocument();
    expect(establishmentsService.getEstablishmentsService).not.toHaveBeenCalled();

    await chooseAudience(ui, "Un restaurante");
    expect(await within(dialog).findByRole("combobox", { name: "Establecimiento" })).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "Un restaurante" })).toBeChecked();

    await chooseAudience(ui, "Todos los restaurantes");
    expect(within(dialog).queryByRole("combobox", { name: "Establecimiento" })).not.toBeInTheDocument();
  });

  it("con el teclado: las flechas mueven la selección entre las opciones y Tab sale del grupo sin recorrerlas", async () => {
    const ui = renderDialog();
    const dialog = await openDialog(ui);
    const all = within(dialog).getByRole("radio", { name: "Todos los restaurantes" });
    const one = within(dialog).getByRole("radio", { name: "Un restaurante" });

    all.focus();
    expect(all).toHaveFocus();

    // The key is held until the selection moves: Radix selects on the focus that follows the keydown, and
    // jsdom would otherwise release the key before that focus lands (a browser takes tens of ms to do it).
    await ui.keyboard("{ArrowDown>}");
    await waitFor(() => expect(one).toBeChecked());
    await ui.keyboard("{/ArrowDown}");
    expect(one).toHaveFocus();
    expect(one).toHaveAttribute("aria-checked", "true");
    expect(all).toHaveAttribute("aria-checked", "false");
    expect(await within(dialog).findByRole("combobox", { name: "Establecimiento" })).toBeInTheDocument();

    await ui.keyboard("{ArrowUp>}");
    await waitFor(() => expect(all).toBeChecked());
    await ui.keyboard("{/ArrowUp}");
    expect(all).toHaveFocus();
    expect(one).toHaveAttribute("aria-checked", "false");

    // The group is one tab stop: Tab leaves it for the next field instead of walking its options
    await ui.tab();
    expect(within(dialog).getByLabelText("Título")).toHaveFocus();
  });
});

describe("CreateNotificationDialog: a todos los restaurantes", () => {
  it("al enviar pide confirmación y no llama al servicio hasta confirmar; manda solo title, body y type PLATFORM", async () => {
    const ui = renderDialog();
    await openDialog(ui);

    await write(ui, "  Mantenimiento  ", "Mañana a las 3 AM.");
    await submit(ui);

    const confirm = await screen.findByRole("alertdialog", { name: "¿Enviar a todos los restaurantes?" });
    expect(within(confirm).getByText(/Mantenimiento/)).toBeInTheDocument();
    expect(confirm).toHaveAccessibleDescription(
      "Se enviará “Mantenimiento” al dueño de cada restaurante de la plataforma. Esta acción no se puede deshacer."
    );
    expect(service.createNotification).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();

    await ui.click(within(confirm).getByRole("button", { name: "Enviar a todos" }));

    await waitFor(() => expect(service.createNotification).toHaveBeenCalledTimes(1));
    const payload = service.createNotification.mock.calls[0][0];
    expect(payload).toEqual({ title: "Mantenimiento", body: "Mañana a las 3 AM.", type: "PLATFORM" });
    // The backend rejects keys it does not know: a mass send has no establishmentId at all
    expect(Object.keys(payload)).not.toContain("establishmentId");
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Notificación enviada");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("'Cancelar' en la confirmación no manda nada y vuelve al formulario con lo escrito", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await write(ui, "Aviso", "Texto largo");
    await submit(ui);

    const confirm = await screen.findByRole("alertdialog");
    await ui.click(within(confirm).getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(service.createNotification).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveValue("Aviso");
    expect(screen.getByLabelText("Mensaje")).toHaveValue("Texto largo");
    expect(screen.getByRole("radio", { name: "Todos los restaurantes" })).toBeChecked();
    // Radix would drop the focus on <body> (an AlertDialog with no trigger): it goes back to the button that asked
    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar notificación" })).toHaveFocus());

    // Cancelling is not final: the same form can be sent after all
    await submit(ui);
    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Enviar a todos" }));
    await waitFor(() => expect(service.createNotification).toHaveBeenCalledTimes(1));
  });

  it("Escape cierra solo la confirmación: el formulario sigue abierto con lo escrito y nada se manda", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await write(ui, "Aviso", "Texto");
    await submit(ui);
    await screen.findByRole("alertdialog");

    await ui.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveValue("Aviso");
    expect(service.createNotification).not.toHaveBeenCalled();
  });

  it("la confirmación foca 'Cancelar' (lo seguro) y, mientras envía, queda abierta con el botón ocupado", async () => {
    let finish: () => void = () => {};
    service.createNotification.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const ui = renderDialog();
    await openDialog(ui);
    await write(ui, "Aviso", "Texto");
    await submit(ui);

    const confirm = await screen.findByRole("alertdialog");
    await waitFor(() => expect(within(confirm).getByRole("button", { name: "Cancelar" })).toHaveFocus());
    await ui.click(within(confirm).getByRole("button", { name: "Enviar a todos" }));

    await waitFor(() => expect(service.createNotification).toHaveBeenCalledTimes(1));
    expect(within(confirm).getByRole("button", { name: "Enviar a todos" })).toBeDisabled();
    expect(within(confirm).getByRole("button", { name: "Enviar a todos" })).toHaveAttribute("aria-busy", "true");
    expect(within(confirm).getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    finish();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("no pide confirmación si el formulario no es válido: avisa debajo de cada campo y no llama al backend", async () => {
    const ui = renderDialog();
    await openDialog(ui);

    await submit(ui);

    expect(await screen.findByText("El título es obligatorio")).toBeInTheDocument();
    expect(screen.getByText("El mensaje es obligatorio")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(service.createNotification).not.toHaveBeenCalled();
  });

  it("un título hecho solo de espacios cuenta como vacío", async () => {
    const ui = renderDialog();
    await openDialog(ui);

    await write(ui, "   ", "Hola");
    await submit(ui);

    expect(await screen.findByText("El título es obligatorio")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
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

describe("CreateNotificationDialog: a un restaurante", () => {
  it("ofrece una lista de establecimientos (por nombre y ciudad) en vez de pedir un id", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un restaurante");

    const select = await screen.findByRole("combobox", { name: "Establecimiento" });
    await waitFor(() => expect(select).not.toBeDisabled());
    expect(screen.queryByPlaceholderText(/id/i)).not.toBeInTheDocument();
    await ui.click(select);

    const options = (await screen.findAllByRole("option")).map((option) => option.textContent);
    expect(options).toEqual(["Almacén Central · Rosario", "La Parrilla de Juan · La Plata"]);
  });

  it("envía de inmediato, sin confirmación, con establishmentId como número y type ESTABLISHMENT", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un restaurante");
    await chooseEstablishment(ui, "La Parrilla de Juan · La Plata");
    await write(ui, "Corte de luz", "Hoy cerramos a las 22.");

    await submit(ui);

    await waitFor(() => expect(service.createNotification).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(service.createNotification).toHaveBeenCalledWith({
      title: "Corte de luz",
      body: "Hoy cerramos a las 22.",
      type: "ESTABLISHMENT",
      establishmentId: 12,
    });
    expect(typeof service.createNotification.mock.calls[0][0].establishmentId).toBe("number");
    expect(toast.success).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("exige elegir el establecimiento y no manda ni pide confirmación", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un restaurante");
    await write(ui, "Aviso", "Texto");

    await submit(ui);

    // "Elige un establecimiento" is also the select's placeholder: the error is the one announced as an alert
    expect(await screen.findByRole("alert")).toHaveTextContent("Elige un establecimiento");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(service.createNotification).not.toHaveBeenCalled();
  });

  it("si la lista de establecimientos no carga lo dice y deja reintentar", async () => {
    establishmentsService.getEstablishmentsService.mockRejectedValueOnce(new Error("boom"));
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un restaurante");

    expect(await screen.findByText(/No se pudo cargar la lista de establecimientos/)).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    await waitFor(() => expect(establishmentsService.getEstablishmentsService).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(/No se pudo cargar la lista/)).not.toBeInTheDocument());
  });

  it("volver a 'Todos los restaurantes' no manda el establecimiento que había elegido", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un restaurante");
    await chooseEstablishment(ui, "Almacén Central · Rosario");
    await chooseAudience(ui, "Todos los restaurantes");
    await write(ui, "Aviso", "Texto");

    await submit(ui);
    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Enviar a todos" }));

    await waitFor(() => expect(service.createNotification).toHaveBeenCalledTimes(1));
    expect(service.createNotification).toHaveBeenCalledWith({ title: "Aviso", body: "Texto", type: "PLATFORM" });
  });
});

describe("CreateNotificationDialog: si el envío falla", () => {
  it.each([
    [403, "No tienes permiso para enviar esta notificación."],
    [500, "No se pudo enviar la notificación. Intenta nuevamente."],
  ])(
    "a todos, %s: un solo aviso en español, la confirmación se cierra y el formulario sigue abierto con lo escrito",
    async (status, message) => {
      service.createNotification.mockRejectedValue(makeAxiosError(status, "backend text in English"));
      const ui = renderDialog();
      await openDialog(ui);
      await write(ui, "Aviso", "Texto");
      await submit(ui);
      await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Enviar a todos" }));

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.success).not.toHaveBeenCalled();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByLabelText("Título")).toHaveValue("Aviso");
      expect(screen.getByLabelText("Mensaje")).toHaveValue("Texto");
      expect(screen.getByRole("button", { name: "Enviar notificación" })).toBeEnabled();
    }
  );

  it.each([
    [403, "No tienes permiso para enviar esta notificación."],
    [404, "El establecimiento elegido ya no existe."],
    [500, "No se pudo enviar la notificación. Intenta nuevamente."],
  ])("a un restaurante, %s: avisa en español y el diálogo sigue abierto con lo escrito", async (status, message) => {
    service.createNotification.mockRejectedValue(makeAxiosError(status, "backend text in English"));
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un restaurante");
    await chooseEstablishment(ui, "La Parrilla de Juan · La Plata");
    await write(ui, "Aviso", "Texto");

    await submit(ui);

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
    expect(toast.error).toHaveBeenCalledTimes(1);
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
    await submit(ui);
    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Enviar a todos" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.")
    );
  });
});

describe("CreateNotificationDialog: al cerrar", () => {
  it("descarta lo escrito: al volver a abrirlo está vacío y con 'Todos los restaurantes'", async () => {
    const ui = renderDialog();
    await openDialog(ui);
    await chooseAudience(ui, "Un restaurante");
    await write(ui, "Borrador", "Texto");

    await ui.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await openDialog(ui);

    expect(screen.getByLabelText("Título")).toHaveValue("");
    expect(screen.getByLabelText("Mensaje")).toHaveValue("");
    expect(screen.getByRole("radio", { name: "Todos los restaurantes" })).toBeChecked();
  });
});
