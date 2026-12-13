import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  CONTACT_MESSAGES_PAGE_SIZE: 20,
  getContactMessagesPageService: vi.fn(),
  getNewContactMessagesCountService: vi.fn(),
  updateContactMessageStatusService: vi.fn(),
  deleteContactMessageService: vi.fn(),
}));
vi.mock("@/modules/contact-messages/services/contactMessagesService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { ContactMessagesScreen } from "@/modules/contact-messages/components/ContactMessagesScreen";
import { makeContactMessage, makeContactMessagesPage } from "../../helpers/contactMessages";
import { makeAxiosError } from "../../helpers/rbac";

const ana = makeContactMessage();
const luis = makeContactMessage({ id: 42, name: "Luis Paz", email: "luis@example.com", subject: "Problema con mi QR", message: "No me abre la carta.", status: "READ" });

const renderScreen = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ContactMessagesScreen />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const lastQuery = () => service.getContactMessagesPageService.mock.calls.at(-1)?.[0];

beforeEach(() => {
  vi.clearAllMocks();
  service.getContactMessagesPageService.mockResolvedValue(makeContactMessagesPage([ana]));
  service.getNewContactMessagesCountService.mockResolvedValue(1);
  service.updateContactMessageStatusService.mockImplementation(async (id: number, status: string) =>
    makeContactMessage({ id, status: status as never, statusChangedAt: status === "NEW" ? null : "2026-12-12T19:00:00.000Z" })
  );
  service.deleteContactMessageService.mockResolvedValue(undefined);
});

describe("ContactMessagesScreen", () => {
  it("abre en «Nuevos» con la cuenta de nuevos y lista el mensaje con quién escribió y el asunto", async () => {
    renderScreen();

    expect(await screen.findByText("Ana Gómez")).toBeInTheDocument();
    expect(screen.getByText("Quiero saber cómo funciona el plan Pro")).toBeInTheDocument();
    expect(lastQuery()).toMatchObject({ page: 0, size: 20, status: "NEW" });
    expect(await screen.findByRole("button", { name: "Nuevos (1)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("1 mensaje en total")).toBeInTheDocument();
  });

  it("cambiar de pestaña pide ese estado desde la primera página", async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");

    await user.click(screen.getByRole("button", { name: "Archivados" }));

    await waitFor(() => expect(lastQuery()).toMatchObject({ page: 0, status: "ARCHIVED" }));
    expect(screen.getByRole("button", { name: "Archivados" })).toHaveAttribute("aria-pressed", "true");
  });

  it("busca por texto recién cuando se deja de escribir y no manda espacios", async () => {
    const user = renderScreen();
    await screen.findByText("Ana Gómez");
    service.getContactMessagesPageService.mockClear();

    await user.type(screen.getByLabelText("Buscar por nombre, email o asunto"), "  ana ");

    await waitFor(() => expect(lastQuery()).toMatchObject({ status: "NEW", search: "ana" }));
    // Never one request per key: the debounce waits for the typing to stop.
    expect(service.getContactMessagesPageService.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("sin mensajes nuevos dice que no hay nada por leer y ofrece ver todos", async () => {
    service.getContactMessagesPageService.mockResolvedValue(makeContactMessagesPage([]));
    service.getNewContactMessagesCountService.mockResolvedValue(0);
    const user = renderScreen();

    expect(await screen.findByText("Nada por leer")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ver todos los mensajes" }));

    await waitFor(() => expect(lastQuery()).toMatchObject({ status: "ALL" }));
  });

  it("si la lista falla dice que no se pudo cargar y reintenta", async () => {
    service.getContactMessagesPageService.mockRejectedValueOnce(makeAxiosError(500, "boom"));
    const user = renderScreen();

    expect(await screen.findByText("No se pudieron cargar los mensajes.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByText("Ana Gómez")).toBeInTheDocument();
  });

  it("abrir un mensaje nuevo lo muestra entero y lo marca como leído", async () => {
    const user = renderScreen();

    await user.click(await screen.findByText("Ana Gómez"));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Quiero saber cómo funciona el plan Pro")).toBeInTheDocument();
    expect(within(dialog).getByTestId("contact-message-body")).toHaveTextContent("Hola, tengo dos locales y quisiera ver una demo.");
    expect(within(dialog).getByText(/desde 190\.123\.45\.67/)).toBeInTheDocument();
    await waitFor(() => expect(service.updateContactMessageStatusService).toHaveBeenCalledWith(41, "READ"));
    expect(await within(dialog).findByText("Leído")).toBeInTheDocument();
    expect(service.updateContactMessageStatusService).toHaveBeenCalledTimes(1);
  });

  it("abrir uno ya leído no cambia nada, y «Responder» abre el correo con «Re: asunto»", async () => {
    service.getContactMessagesPageService.mockResolvedValue(makeContactMessagesPage([luis]));
    const user = renderScreen();

    await user.click(await screen.findByText("Luis Paz"));

    const dialog = await screen.findByRole("dialog");
    expect(service.updateContactMessageStatusService).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("link", { name: /Responder/ })).toHaveAttribute(
      "href",
      "mailto:luis@example.com?subject=Re%3A%20Problema%20con%20mi%20QR"
    );
  });

  it("desde el mensaje se archiva, se vuelve a marcar como no leído y se avisa", async () => {
    service.getContactMessagesPageService.mockResolvedValue(makeContactMessagesPage([luis]));
    const user = renderScreen();
    await user.click(await screen.findByText("Luis Paz"));
    const dialog = await screen.findByRole("dialog");

    await user.click(within(dialog).getByRole("button", { name: "Archivar" }));

    await waitFor(() => expect(service.updateContactMessageStatusService).toHaveBeenCalledWith(42, "ARCHIVED"));
    expect(toast.success).toHaveBeenCalledWith("Mensaje archivado");
    expect(await within(dialog).findByText("Archivado")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Marcar como no leído" }));

    await waitFor(() => expect(service.updateContactMessageStatusService).toHaveBeenCalledWith(42, "NEW"));
    expect(await within(dialog).findByText("Nuevo")).toBeInTheDocument();
  });

  it("archivar desde la fila no abre el mensaje", async () => {
    service.getContactMessagesPageService.mockResolvedValue(makeContactMessagesPage([luis]));
    const user = renderScreen();

    await user.click(await screen.findByRole("button", { name: "Archivar el mensaje de Luis Paz" }));

    await waitFor(() => expect(service.updateContactMessageStatusService).toHaveBeenCalledWith(42, "ARCHIVED"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("un mensaje archivado no ofrece archivar en la fila", async () => {
    service.getContactMessagesPageService.mockResolvedValue(makeContactMessagesPage([makeContactMessage({ id: 43, name: "Eva", status: "ARCHIVED" })]));
    renderScreen();

    await screen.findByText("Eva");

    expect(screen.queryByRole("button", { name: "Archivar el mensaje de Eva" })).not.toBeInTheDocument();
  });

  it("eliminar pide confirmación, dice que no se puede deshacer y recién ahí borra", async () => {
    const user = renderScreen();
    await user.click(await screen.findByRole("button", { name: "Eliminar el mensaje de Ana Gómez" }));

    const confirm = await screen.findByRole("alertdialog");
    expect(confirm).toHaveTextContent("No se puede deshacer");
    expect(service.deleteContactMessageService).not.toHaveBeenCalled();

    await user.click(within(confirm).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(service.deleteContactMessageService).toHaveBeenCalledWith(41));
    expect(toast.success).toHaveBeenCalledWith("Mensaje eliminado");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("cancelar la confirmación no borra nada", async () => {
    const user = renderScreen();
    await user.click(await screen.findByRole("button", { name: "Eliminar el mensaje de Ana Gómez" }));
    const confirm = await screen.findByRole("alertdialog");

    await user.click(within(confirm).getByRole("button", { name: "Cancelar" }));

    expect(service.deleteContactMessageService).not.toHaveBeenCalled();
  });

  it("si el borrado falla (otro admin ya lo borró) cierra la confirmación y no avisa de éxito", async () => {
    service.deleteContactMessageService.mockRejectedValue(makeAxiosError(404, "not found"));
    const user = renderScreen();
    await user.click(await screen.findByRole("button", { name: "Eliminar el mensaje de Ana Gómez" }));
    const confirm = await screen.findByRole("alertdialog");

    await user.click(within(confirm).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toast.success).not.toHaveBeenCalledWith("Mensaje eliminado");
  });
});
