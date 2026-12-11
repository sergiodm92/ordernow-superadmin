import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Los diálogos de Radix en jsdom (y uno adentro de otro) tardan en frío: 5 s se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getPricingFeaturesService: vi.fn(),
  createPricingFeatureService: vi.fn(),
  updatePricingFeatureService: vi.fn(),
  reorderPricingFeaturesService: vi.fn(),
  deletePricingFeatureService: vi.fn(),
  getContactInfoService: vi.fn(),
  updateContactInfoService: vi.fn(),
  getBillingTermsService: vi.fn(),
  updateBillingTermsService: vi.fn(),
}));
vi.mock("@/modules/admin/services/platformSettingsService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { PricingFeaturesDialog } from "@/modules/admin/components/plans/PricingFeaturesDialog";
import type { PricingFeature } from "@/modules/admin/types/platformSettings";
import { makePricingCatalog } from "../../../../helpers/plans";
import { installFakePricingBackend } from "../../../../helpers/pricingFeaturesBackend";
import { makeAxiosError } from "../../../../helpers/rbac";

const renderDialog = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PricingFeaturesDialog trigger={<button type="button">Administrar funciones</button>} />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const openDialog = async () => {
  const ui = renderDialog();
  await ui.click(screen.getByRole("button", { name: "Administrar funciones" }));
  await screen.findByRole("dialog", { name: "Funciones de la página de precios" });
  return ui;
};

/** El campo de una línea de una función ya listada, por el nombre con el que se leía al abrir. */
const spanishBox = (label: string) => screen.findByRole("textbox", { name: `Texto en español de «${label}»` });
const englishBox = (label: string) => screen.findByRole("textbox", { name: `Texto en inglés de «${label}»` });
const saveButton = (label: string) => screen.getByRole("button", { name: `Guardar cambios de «${label}»` });

/** Los nombres de las funciones listadas, en orden de pantalla. */
const listedOrder = () =>
  screen
    .getAllByRole("button", { name: /^Subir «/ })
    .map((button) => /^Subir «(.*)»$/.exec(button.getAttribute("aria-label") ?? "")![1]);

const replace = async (ui: ReturnType<typeof userEvent.setup>, box: HTMLElement, text: string) => {
  await ui.clear(box);
  if (text) await ui.type(box, text);
};

beforeEach(() => {
  vi.clearAllMocks();
  installFakePricingBackend(service, makePricingCatalog());
});

describe("PricingFeaturesDialog: lectura", () => {
  it("cerrado no pide nada; al abrirlo muestra el título, la nota de que los cambios se ven al instante y cada función", async () => {
    const ui = renderDialog();
    expect(service.getPricingFeaturesService).not.toHaveBeenCalled();

    await ui.click(screen.getByRole("button", { name: "Administrar funciones" }));

    const dialog = within(await screen.findByRole("dialog", { name: "Funciones de la página de precios" }));
    expect(
      dialog.getByText("Los cambios de texto se ven en todos los planes y en la página de precios al instante.")
    ).toBeInTheDocument();
    expect(await spanishBox("Carta online con QR")).toHaveValue("Carta online con QR");
    expect(await englishBox("Carta online con QR")).toHaveValue("Online menu with QR");
    expect(dialog.getByText("Código: SPLIT")).toBeInTheDocument();
    expect(listedOrder()).toEqual(makePricingCatalog().map((feature) => feature.labelEs));
  });

  it("mientras carga muestra un estado de carga, no una lista vacía", async () => {
    service.getPricingFeaturesService.mockReturnValue(new Promise(() => {}));
    await openDialog();

    expect(screen.getByRole("status", { name: "Cargando las funciones" })).toBeInTheDocument();
    expect(screen.queryByText("Todavía no hay funciones. Agregá la primera acá abajo.")).not.toBeInTheDocument();
  });

  it("si la carga falla muestra el error con Reintentar, y reintenta", async () => {
    service.getPricingFeaturesService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = await openDialog();

    expect(await screen.findByText("No se pudieron cargar las funciones de la página de precios.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await spanishBox("Carta online con QR")).toBeInTheDocument();
  });

  it("sin funciones lo dice y sigue ofreciendo agregar la primera", async () => {
    installFakePricingBackend(service, []);
    await openDialog();

    expect(await screen.findByText("Todavía no hay funciones. Agregá la primera acá abajo.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Nueva función en español" })).toBeInTheDocument();
  });
});

describe("PricingFeaturesDialog: editar los textos", () => {
  it("Guardar está apagado hasta que se cambia algo", async () => {
    const ui = await openDialog();

    const es = await spanishBox("Carta online con QR");
    expect(saveButton("Carta online con QR")).toBeDisabled();

    await ui.type(es, "!");
    expect(saveButton("Carta online con QR")).toBeEnabled();
  });

  it("manda solo la línea que cambió, avisa y deja la fila con lo guardado", async () => {
    const ui = await openDialog();

    await replace(ui, await spanishBox("Carta online con QR"), "Carta digital con QR");
    await ui.click(saveButton("Carta online con QR"));

    await waitFor(() => expect(service.updatePricingFeatureService).toHaveBeenCalledTimes(1));
    expect(service.updatePricingFeatureService).toHaveBeenCalledWith("QR", { labelEs: "Carta digital con QR" });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Función guardada"));
    expect(await spanishBox("Carta digital con QR")).toHaveValue("Carta digital con QR");
    expect(saveButton("Carta digital con QR")).toBeDisabled();
  });

  it("si se cambian las dos líneas, las dos viajan", async () => {
    const ui = await openDialog();

    await replace(ui, await spanishBox("Promociones y descuentos"), "Ofertas");
    await replace(ui, await englishBox("Promociones y descuentos"), "Deals");
    await ui.click(saveButton("Promociones y descuentos"));

    await waitFor(() => expect(service.updatePricingFeatureService).toHaveBeenCalledTimes(1));
    expect(service.updatePricingFeatureService).toHaveBeenCalledWith("PROMOTIONS", { labelEs: "Ofertas", labelEn: "Deals" });
  });

  it("recorta los espacios de los costados antes de mandar", async () => {
    const ui = await openDialog();

    await replace(ui, await englishBox("Carta online con QR"), "  Menu with QR  ");
    await ui.click(saveButton("Carta online con QR"));

    await waitFor(() => expect(service.updatePricingFeatureService).toHaveBeenCalledTimes(1));
    expect(service.updatePricingFeatureService).toHaveBeenCalledWith("QR", { labelEn: "Menu with QR" });
  });

  it("Enter en una de las líneas guarda igual que el botón", async () => {
    const ui = await openDialog();

    await replace(ui, await englishBox("Carta online con QR"), "QR menu");
    await ui.keyboard("{Enter}");

    await waitFor(() => expect(service.updatePricingFeatureService).toHaveBeenCalledTimes(1));
    expect(service.updatePricingFeatureService).toHaveBeenCalledWith("QR", { labelEn: "QR menu" });
  });

  it("volver a escribir lo que ya estaba no es un cambio", async () => {
    const ui = await openDialog();

    const es = await spanishBox("Carta online con QR");
    await ui.type(es, "x");
    await ui.type(es, "{Backspace}");

    expect(saveButton("Carta online con QR")).toBeDisabled();
  });

  it("una línea vacía muestra el error, apaga Guardar y no llama al backend", async () => {
    const ui = await openDialog();

    const es = await spanishBox("Carta online con QR");
    await replace(ui, es, "   ");
    await ui.keyboard("{Enter}");

    expect(screen.getAllByText("No puede estar vacío.")).toHaveLength(1);
    expect(es).toBeInvalid();
    expect(saveButton("Carta online con QR")).toBeDisabled();
    expect(service.updatePricingFeatureService).not.toHaveBeenCalled();
  });

  it("las líneas aceptan hasta 120 caracteres (el tope del backend)", async () => {
    await openDialog();

    expect(await spanishBox("Carta online con QR")).toHaveAttribute("maxlength", "120");
    expect(await englishBox("Carta online con QR")).toHaveAttribute("maxlength", "120");
  });

  it("si el guardado falla no avisa éxito y deja lo escrito para corregirlo", async () => {
    service.updatePricingFeatureService.mockRejectedValueOnce(makeAxiosError(404, "Pricing feature not found"));
    const ui = await openDialog();

    await replace(ui, await spanishBox("Carta online con QR"), "Otra cosa");
    await ui.click(saveButton("Carta online con QR"));

    await waitFor(() => expect(service.updatePricingFeatureService).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalled();
    expect(await spanishBox("Carta online con QR")).toHaveValue("Otra cosa");
    await waitFor(() => expect(saveButton("Carta online con QR")).toBeEnabled());
  });
});

describe("PricingFeaturesDialog: orden", () => {
  it("la primera no sube y la última no baja", async () => {
    await openDialog();

    await spanishBox("Carta online con QR");
    expect(screen.getByRole("button", { name: "Subir «Carta online con QR»" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar «Cada comensal paga su parte desde la mesa»" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Subir «Cocina y caja en tiempo real»" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Bajar «Carta online con QR»" })).toBeEnabled();
  });

  it("bajar una manda el catálogo ENTERO en el orden nuevo y la lista lo muestra", async () => {
    const ui = await openDialog();

    await ui.click(await screen.findByRole("button", { name: "Bajar «Carta online con QR»" }));

    await waitFor(() => expect(service.reorderPricingFeaturesService).toHaveBeenCalledTimes(1));
    expect(service.reorderPricingFeaturesService).toHaveBeenCalledWith([
      "KITCHEN",
      "QR",
      "TABLES",
      "OPTIONS",
      "PROMOTIONS",
      "PAYMENTS",
      "BRAND",
      "ACCOUNTS",
      "SPLIT",
    ]);
    await waitFor(() => expect(listedOrder().slice(0, 2)).toEqual(["Cocina y caja en tiempo real", "Carta online con QR"]));
  });

  it("subir una la pasa un lugar arriba", async () => {
    const ui = await openDialog();

    await ui.click(await screen.findByRole("button", { name: "Subir «Promociones y descuentos»" }));

    await waitFor(() => expect(service.reorderPricingFeaturesService).toHaveBeenCalledTimes(1));
    expect(service.reorderPricingFeaturesService.mock.calls[0][0].slice(2, 6)).toEqual([
      "TABLES",
      "PROMOTIONS",
      "OPTIONS",
      "PAYMENTS",
    ]);
  });

  it("mientras un movimiento está en camino los botones de orden esperan (otro saldría de un orden viejo)", async () => {
    let finish: (catalog: PricingFeature[]) => void = () => {};
    service.reorderPricingFeaturesService.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const ui = await openDialog();

    await ui.click(await screen.findByRole("button", { name: "Bajar «Carta online con QR»" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Bajar «Cocina y caja en tiempo real»" })).toBeDisabled());
    expect(screen.getByRole("button", { name: "Subir «Promociones y descuentos»" })).toBeDisabled();

    finish(makePricingCatalog());
    await waitFor(() => expect(screen.getByRole("button", { name: "Bajar «Cocina y caja en tiempo real»" })).toBeEnabled());
  });
});

describe("PricingFeaturesDialog: agregar", () => {
  const newEs = () => screen.findByRole("textbox", { name: "Nueva función en español" });
  const newEn = () => screen.findByRole("textbox", { name: "Nueva función en inglés" });
  const addButton = () => screen.getByRole("button", { name: "Agregar" });

  it("Agregar espera a que estén las dos líneas", async () => {
    const ui = await openDialog();

    expect(addButton()).toBeDisabled();
    await ui.type(await newEs(), "Reportes de ventas");
    expect(addButton()).toBeDisabled();
    await ui.type(await newEn(), "Sales reports");
    expect(addButton()).toBeEnabled();
  });

  it("agrega con las dos líneas recortadas, avisa, deja la nueva al final y vacía el formulario", async () => {
    const ui = await openDialog();

    await ui.type(await newEs(), "  Reportes de ventas ");
    await ui.type(await newEn(), "Sales reports");
    await ui.click(addButton());

    await waitFor(() => expect(service.createPricingFeatureService).toHaveBeenCalledTimes(1));
    expect(service.createPricingFeatureService).toHaveBeenCalledWith({
      labelEs: "Reportes de ventas",
      labelEn: "Sales reports",
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Función agregada"));
    expect(await spanishBox("Reportes de ventas")).toHaveValue("Reportes de ventas");
    expect(listedOrder().at(-1)).toBe("Reportes de ventas");
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Nueva función en español" })).toHaveValue(""));
    expect(screen.getByRole("textbox", { name: "Nueva función en inglés" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Nueva función en español" })).toHaveFocus();
  });

  it("Enter en la línea en inglés también agrega", async () => {
    const ui = await openDialog();

    await ui.type(await newEs(), "Reportes");
    await ui.type(await newEn(), "Reports{Enter}");

    await waitFor(() => expect(service.createPricingFeatureService).toHaveBeenCalledTimes(1));
    expect(service.createPricingFeatureService).toHaveBeenCalledWith({ labelEs: "Reportes", labelEn: "Reports" });
  });

  it("Enter con una línea sin escribir no manda nada", async () => {
    const ui = await openDialog();

    await ui.type(await newEs(), "Reportes{Enter}");

    expect(service.createPricingFeatureService).not.toHaveBeenCalled();
  });

  it("si agregar falla no avisa éxito y deja lo escrito", async () => {
    service.createPricingFeatureService.mockRejectedValueOnce(makeAxiosError(400, "labelEs must be shorter"));
    const ui = await openDialog();

    await ui.type(await newEs(), "Reportes");
    await ui.type(await newEn(), "Reports");
    await ui.click(addButton());

    await waitFor(() => expect(service.createPricingFeatureService).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalled();
    expect(await newEs()).toHaveValue("Reportes");
    expect(await newEn()).toHaveValue("Reports");
    await waitFor(() => expect(addButton()).toBeEnabled());
  });
});

describe("PricingFeaturesDialog: eliminar", () => {
  const openDelete = async (ui: ReturnType<typeof userEvent.setup>, label: string) => {
    await ui.click(await screen.findByRole("button", { name: `Eliminar «${label}»` }));
    return within(await screen.findByRole("alertdialog"));
  };

  it("pregunta antes: se quita de todos los planes que la tengan y no se puede deshacer", async () => {
    const ui = await openDialog();

    const confirm = await openDelete(ui, "Carta online con QR");

    expect(confirm.getByText("Eliminar función")).toBeInTheDocument();
    expect(
      confirm.getByText("Se quita «Carta online con QR» de todos los planes que la tengan y no se puede deshacer.")
    ).toBeInTheDocument();
    expect(service.deletePricingFeatureService).not.toHaveBeenCalled();
  });

  it("Cancelar no elimina nada", async () => {
    const ui = await openDialog();

    const confirm = await openDelete(ui, "Carta online con QR");
    await ui.click(confirm.getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(service.deletePricingFeatureService).not.toHaveBeenCalled();
    expect(await spanishBox("Carta online con QR")).toBeInTheDocument();
  });

  it("confirmar elimina, saca la fila y dice de cuántos planes se quitó", async () => {
    const ui = await openDialog();

    const confirm = await openDelete(ui, "Carta online con QR");
    await ui.click(confirm.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(service.deletePricingFeatureService).toHaveBeenCalledWith("QR"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(await screen.findByText("«Carta online con QR» se eliminó y se quitó de 2 planes.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Texto en español de «Carta online con QR»" })).not.toBeInTheDocument()
    );
    expect(toast.success).toHaveBeenCalledWith("Función eliminada");
  });

  it("si ningún plan la tenía lo dice con palabras", async () => {
    installFakePricingBackend(service, makePricingCatalog(), { removedFromPlans: 0 });
    const ui = await openDialog();

    const confirm = await openDelete(ui, "Promociones y descuentos");
    await ui.click(confirm.getByRole("button", { name: "Eliminar" }));

    expect(await screen.findByText("«Promociones y descuentos» se eliminó. Ningún plan la tenía.")).toBeInTheDocument();
  });

  it("si eliminar falla la pregunta sigue abierta y no se dice que se eliminó", async () => {
    service.deletePricingFeatureService.mockRejectedValueOnce(makeAxiosError(404, "Pricing feature not found"));
    const ui = await openDialog();

    const confirm = await openDelete(ui, "Carta online con QR");
    await ui.click(confirm.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(service.deletePricingFeatureService).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.queryByText(/se eliminó/)).not.toBeInTheDocument();
  });
});
