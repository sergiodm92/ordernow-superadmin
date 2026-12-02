import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";

// Radix dialogs in jsdom are slow on a cold or loaded machine: 1 s of waiting is not enough.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getSupportNotice: vi.fn(),
  updateSupportNotice: vi.fn(),
}));
vi.mock("@/modules/support-chat/services/supportChatService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { SupportNoticeDialog } from "@/modules/support-chat/components/SupportNoticeDialog";
import { supportChatKeys } from "@/modules/support-chat/hooks/queryKeys";
import { makeAxiosError } from "../../helpers/rbac";
import { makeNotice } from "../../helpers/supportChat";

const DEFAULT_TEXT = "Atendemos de lunes a viernes de 9 a 18 h.";

const renderDialog = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SupportNoticeDialog />
    </QueryClientProvider>
  );
  return { client, ui: userEvent.setup() };
};

const trigger = () => screen.getByRole("button", { name: /Aviso para restaurantes/ });

const openDialog = async (ui: ReturnType<typeof userEvent.setup>) => {
  await ui.click(trigger());
  return screen.findByRole("dialog", { name: "Aviso fijo del chat" });
};

/** The textarea, once the notice has been read into the form. */
const textbox = () => screen.findByRole("textbox", { name: "Texto del aviso" });

/** Replaces the whole text in one change (a paste: fast and exact for the long and emoji-heavy ones). */
const setText = async (value: string) => {
  fireEvent.change(await textbox(), { target: { value } });
};

const save = () => screen.getByRole("button", { name: "Guardar" });

const json = (status: number, data: unknown) =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "Error",
    headers: {},
    config: {} as never,
    data,
  });

beforeEach(() => {
  vi.clearAllMocks();
  service.getSupportNotice.mockResolvedValue(makeNotice());
  service.updateSupportNotice.mockImplementation(async (payload: { text: string; enabled: boolean }) =>
    makeNotice({ ...payload, updatedAt: "2026-12-02T10:00:00.000Z", updatedBy: { id: "admin-2", name: "Sergio Root" } })
  );
});

describe("El botón del encabezado", () => {
  it("dice «Aviso para restaurantes» y, con el aviso activado, «Activo»", async () => {
    renderDialog();

    const button = trigger();
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(await within(button).findByText("Activo")).toHaveAttribute("data-tone", "success");
  });

  it("con el aviso desactivado dice «Desactivado»", async () => {
    service.getSupportNotice.mockResolvedValue(makeNotice({ enabled: false }));
    renderDialog();

    expect(await within(trigger()).findByText("Desactivado")).toHaveAttribute("data-tone", "neutral");
  });

  it("mientras lo lee no inventa un estado, y si la lectura falla no pone ninguno", async () => {
    service.getSupportNotice.mockRejectedValue(makeAxiosError(500, "boom"));
    renderDialog();

    await waitFor(() => expect(service.getSupportNotice).toHaveBeenCalled());
    expect(within(trigger()).queryByText("Activo")).not.toBeInTheDocument();
    expect(within(trigger()).queryByText("Desactivado")).not.toBeInTheDocument();
  });
});

describe("El diálogo: lectura", () => {
  it("muestra el esqueleto mientras lee el aviso", async () => {
    service.getSupportNotice.mockReturnValue(new Promise(() => {}));
    const { ui } = renderDialog();

    const dialog = await openDialog(ui);
    expect(within(dialog).getByRole("status", { name: "Cargando el aviso" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it("si la lectura falla, lo dice y deja reintentar", async () => {
    // The page's own read fails, and so does the one the dialog makes when it opens: then the retry works.
    service.getSupportNotice.mockRejectedValueOnce(makeAxiosError(500, "boom")).mockRejectedValueOnce(makeAxiosError(500, "boom")).mockResolvedValue(makeNotice());
    const { ui } = renderDialog();

    const dialog = await openDialog(ui);
    expect(await within(dialog).findByText("No se pudo cargar el aviso.")).toBeInTheDocument();
    expect(save()).toBeDisabled();

    await ui.click(within(dialog).getByRole("button", { name: "Reintentar" }));
    expect(await textbox()).toHaveValue(DEFAULT_TEXT);
  });

  it("trae el texto guardado, el texto de ayuda, el interruptor y quién lo editó por última vez", async () => {
    const { ui } = renderDialog();

    const dialog = await openDialog(ui);
    expect(await textbox()).toHaveValue(DEFAULT_TEXT);
    expect(within(dialog).getByText(/Lo ven todos los restaurantes fijo arriba de su chat con OrderNow/)).toBeInTheDocument();
    expect(within(dialog).getByRole("switch", { name: "Mostrar a los restaurantes" })).toBeChecked();
    expect(within(dialog).getByText(/^Última edición: .* por Ana Root$/)).toBeInTheDocument();
    expect(within(dialog).getByText(`${[...DEFAULT_TEXT].length} / 1000`)).toBeInTheDocument();
  });

  it("el texto de fábrica (sin quien lo editó) no trae la leyenda de última edición", async () => {
    service.getSupportNotice.mockResolvedValue(makeNotice({ updatedBy: null }));
    const { ui } = renderDialog();

    const dialog = await openDialog(ui);
    await textbox();
    expect(within(dialog).queryByText(/Última edición/)).not.toBeInTheDocument();
  });

  it("lo lee otra vez cada vez que se abre: alguien más pudo guardar", async () => {
    const { ui } = renderDialog();
    await openDialog(ui);
    await textbox();
    await waitFor(() => expect(service.getSupportNotice.mock.calls.length).toBeGreaterThanOrEqual(1));
    const callsWhenOpened = service.getSupportNotice.mock.calls.length;

    service.getSupportNotice.mockResolvedValue(makeNotice({ text: "Lo cambió otro admin" }));
    await ui.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await ui.click(trigger());

    expect(await screen.findByDisplayValue("Lo cambió otro admin")).toBeInTheDocument();
    expect(service.getSupportNotice.mock.calls.length).toBeGreaterThan(callsWhenOpened);
  });
});

describe("El diálogo: validación y contadores", () => {
  it("sin cambios «Guardar» está desactivado", async () => {
    const { ui } = renderDialog();
    await openDialog(ui);
    await textbox();

    expect(save()).toBeDisabled();
  });

  it("un cambio de texto lo activa, y volver al texto guardado lo desactiva otra vez", async () => {
    const { ui } = renderDialog();
    await openDialog(ui);

    await setText("Otro horario");
    expect(save()).toBeEnabled();

    await setText(`  ${DEFAULT_TEXT}\n`);
    expect(save()).toBeDisabled();
  });

  it("el interruptor también cuenta como cambio", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);
    await textbox();

    await ui.click(within(dialog).getByRole("switch", { name: "Mostrar a los restaurantes" }));
    expect(save()).toBeEnabled();
  });

  it("el contador cuenta en puntos de código: un emoji es UNO", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);

    await setText("😀😀😀");
    expect(within(dialog).getByText("3 / 1000")).toBeInTheDocument();
    expect("😀😀😀".length).toBe(6);
  });

  it("con 1000 emojis (2000 unidades UTF-16) se puede guardar; con 1001, no", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);

    await setText("😀".repeat(1000));
    expect(within(dialog).getByText("1000 / 1000")).not.toHaveClass("text-red-600");
    expect(save()).toBeEnabled();

    await setText("😀".repeat(1001));
    const counter = within(dialog).getByText("1001 / 1000");
    expect(counter).toHaveClass("text-red-600");
    expect(within(dialog).getByRole("alert")).toHaveTextContent("El aviso es demasiado largo: el máximo es de 1000 caracteres.");
    expect(screen.getByRole("textbox", { name: "Texto del aviso" })).toHaveAttribute("aria-invalid", "true");
    expect(save()).toBeDisabled();
  });

  it("pasarse de 12 saltos de línea lo dice y bloquea; con 12 se puede guardar", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);

    await setText("x\n".repeat(12) + "x");
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(save()).toBeEnabled();

    await setText("x\n".repeat(13) + "x");
    expect(within(dialog).getByRole("alert")).toHaveTextContent("El aviso tiene demasiadas líneas: el máximo es de 12 saltos de línea.");
    expect(save()).toBeDisabled();
  });

  it("activado y sin texto: lo explica en el campo y no deja guardar", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);

    await setText("   \n ");
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Escribí el texto del aviso o desactivalo para que no se muestre.");
    expect(save()).toBeDisabled();
  });

  it("desactivado, el texto vacío es válido (el backend lo acepta) y se guarda", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);
    await setText("");
    await ui.click(within(dialog).getByRole("switch", { name: "Mostrar a los restaurantes" }));

    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    await ui.click(save());

    await waitFor(() => expect(service.updateSupportNotice).toHaveBeenCalledWith({ text: "", enabled: false }));
  });
});

describe("El diálogo: vista previa", () => {
  it("muestra el borrador como lo ven los restaurantes: texto plano con los saltos de línea", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);

    await setText("Lunes a viernes\n<b>9 a 18 h</b>");
    const preview = within(dialog).getByRole("region", { name: "Así lo ven los restaurantes" });
    const text = within(preview).getByTestId("notice-preview-text");
    expect(text).toHaveClass("whitespace-pre-wrap");
    expect(text.textContent).toBe("Lunes a viernes\n<b>9 a 18 h</b>");
    // Plain text: the markup is shown, never rendered.
    expect(text.querySelector("b")).toBeNull();
  });

  it("una palabra larguísima no estira la tarjeta (se parte donde haga falta)", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);

    await setText("a".repeat(400));
    expect(within(dialog).getByTestId("notice-preview-text")).toHaveClass("[overflow-wrap:anywhere]");
    expect(screen.getByRole("textbox", { name: "Texto del aviso" })).toHaveClass("[overflow-wrap:anywhere]");
  });

  it("desactivado no muestra la tarjeta: avisa que los restaurantes no ven nada", async () => {
    service.getSupportNotice.mockResolvedValue(makeNotice({ enabled: false }));
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);
    await textbox();

    const preview = within(dialog).getByRole("region", { name: "Así lo ven los restaurantes" });
    expect(within(preview).getByText("El aviso está desactivado: los restaurantes no ven nada.")).toBeInTheDocument();
    expect(within(preview).queryByTestId("notice-preview-text")).not.toBeInTheDocument();
  });

  it("apagar el interruptor saca la tarjeta al instante, y prenderlo con el texto vacío no muestra una tarjeta vacía", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);
    await textbox();
    const preview = () => within(dialog).getByRole("region", { name: "Así lo ven los restaurantes" });

    await ui.click(within(dialog).getByRole("switch", { name: "Mostrar a los restaurantes" }));
    expect(within(preview()).queryByTestId("notice-preview-text")).not.toBeInTheDocument();
    expect(within(preview()).getByText("El aviso está desactivado: los restaurantes no ven nada.")).toBeInTheDocument();

    await setText("");
    await ui.click(within(dialog).getByRole("switch", { name: "Mostrar a los restaurantes" }));
    expect(within(preview()).queryByTestId("notice-preview-text")).not.toBeInTheDocument();
    expect(within(preview()).getByText(/Todavía no escribiste el aviso/)).toBeInTheDocument();
  });
});

describe("El diálogo: guardar", () => {
  it("envía exactamente { text, enabled } con el texto limpio, avisa y cierra", async () => {
    const { client, ui } = renderDialog();
    await openDialog(ui);

    await setText("  Respondemos en 2 horas.\r\nGracias.  ");
    await ui.click(save());

    await waitFor(() => expect(service.updateSupportNotice).toHaveBeenCalledTimes(1));
    const payload = service.updateSupportNotice.mock.calls[0][0];
    expect(payload).toStrictEqual({ text: "Respondemos en 2 horas.\nGracias.", enabled: true });
    expect(Object.keys(payload)).toEqual(["text", "enabled"]);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Aviso actualizado"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // The answer goes straight into the cache: nothing is read again for it.
    expect(client.getQueryData(supportChatKeys.notice)).toMatchObject({ text: "Respondemos en 2 horas.\nGracias.", updatedBy: { name: "Sergio Root" } });
  });

  it("al reabrirlo muestra lo guardado y quién lo guardó", async () => {
    const { ui } = renderDialog();
    await openDialog(ui);
    await setText("Nuevo texto");
    await ui.click(save());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    service.getSupportNotice.mockResolvedValue(makeNotice({ text: "Nuevo texto", updatedBy: { id: "admin-2", name: "Sergio Root" }, updatedAt: "2026-12-02T10:00:00.000Z" }));
    const dialog = await openDialog(ui);
    expect(await textbox()).toHaveValue("Nuevo texto");
    expect(within(dialog).getByText(/por Sergio Root$/)).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it("el estado del botón sigue lo guardado", async () => {
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);
    await ui.click(within(dialog).getByRole("switch", { name: "Mostrar a los restaurantes" }));
    await ui.click(save());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(within(trigger()).getByText("Desactivado")).toBeInTheDocument();
  });

  it("mientras guarda: spinner, botones sin poder tocarse y el diálogo no se cierra", async () => {
    let resolve: (value: unknown) => void = () => {};
    service.updateSupportNotice.mockReturnValue(new Promise((done) => (resolve = done)));
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);
    await setText("Texto nuevo");

    await ui.click(save());
    await waitFor(() => expect(save()).toBeDisabled());
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(save().querySelector(".animate-spin")).not.toBeNull();

    await ui.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(within(dialog).getByRole("textbox", { name: "Texto del aviso" })).toHaveAttribute("readonly");

    resolve(makeNotice({ text: "Texto nuevo" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("El diálogo: errores al guardar", () => {
  it("un 400 con details sobre «text» va debajo del campo, con su mensaje, sin toast, y se limpia al escribir", async () => {
    service.updateSupportNotice.mockRejectedValue(
      json(400, { message: "x", details: [{ field: "text", message: "Escribí el texto del aviso o desactivalo para que no se muestre." }] })
    );
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);
    await setText("Un texto que el servidor rechaza");

    await ui.click(save());

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Escribí el texto del aviso o desactivalo para que no se muestre.");
    const field = screen.getByRole("textbox", { name: "Texto del aviso" });
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field.getAttribute("aria-describedby")).toContain(alert.id);
    expect(field).toHaveFocus();
    expect(toast.error).not.toHaveBeenCalled();
    // The draft stays for a retry, and the dialog stays open.
    expect(field).toHaveValue("Un texto que el servidor rechaza");

    await setText("Otro intento");
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(save()).toBeEnabled();
  });

  it("cualquier otro error (un 500, sin conexión) es un toast con las palabras del panel, y el borrador se conserva", async () => {
    service.updateSupportNotice.mockRejectedValueOnce(makeAxiosError(500, "Internal server error"));
    const { ui } = renderDialog();
    const dialog = await openDialog(ui);
    await setText("Texto que no se guarda");

    await ui.click(save());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Ocurrió un error en el servidor. Probá de nuevo en unos minutos."));
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Texto del aviso" })).toHaveValue("Texto que no se guarda");
    expect(toast.success).not.toHaveBeenCalled();

    // The save can be tried again.
    await waitFor(() => expect(save()).toBeEnabled());
    await ui.click(save());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Aviso actualizado"));
  });

  it("un 400 que no nombra el texto es un toast con el mensaje del servidor", async () => {
    service.updateSupportNotice.mockRejectedValueOnce(json(400, { message: "property foo should not exist", details: [{ field: "foo", message: "x" }] }));
    const { ui } = renderDialog();
    await openDialog(ui);
    await setText("Algo");

    await ui.click(save());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("property foo should not exist"));
  });
});

describe("El diálogo: cerrar", () => {
  it("sin cambios, «Cancelar» cierra sin preguntar y el foco vuelve al botón", async () => {
    const { ui } = renderDialog();
    await openDialog(ui);
    await textbox();

    await ui.click(screen.getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
  });

  it("con cambios, «Cancelar» pregunta antes de descartar; «Seguir editando» vuelve al texto intacto", async () => {
    const { ui } = renderDialog();
    await openDialog(ui);
    await setText("Un borrador a medias");

    await ui.click(screen.getByRole("button", { name: "Cancelar" }));

    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText("¿Descartar los cambios?")).toBeInTheDocument();
    await ui.click(within(confirm).getByRole("button", { name: "Seguir editando" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Aviso fijo del chat" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Texto del aviso" })).toHaveValue("Un borrador a medias");
    expect(save()).toBeEnabled();
  });

  it("«Descartar» cierra, tira el borrador y devuelve el foco al botón", async () => {
    const { ui } = renderDialog();
    await openDialog(ui);
    await setText("Un borrador a medias");
    await ui.click(screen.getByRole("button", { name: "Cancelar" }));

    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Descartar" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(service.updateSupportNotice).not.toHaveBeenCalled();
    await waitFor(() => expect(trigger()).toHaveFocus());

    await ui.click(trigger());
    expect(await screen.findByDisplayValue(DEFAULT_TEXT)).toBeInTheDocument();
  });

  it("Escape con cambios también pregunta; sin cambios cierra", async () => {
    const { ui } = renderDialog();
    await openDialog(ui);
    await setText("Un borrador a medias");

    await ui.keyboard("{Escape}");
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Seguir editando" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    await setText(DEFAULT_TEXT);
    await ui.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("el foco entra al campo de texto al abrir", async () => {
    const { ui } = renderDialog();
    await openDialog(ui);

    await waitFor(() => expect(screen.getByRole("textbox", { name: "Texto del aviso" })).toHaveFocus());
  });
});
