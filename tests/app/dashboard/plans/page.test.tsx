import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// El formulario de planes es grande (jsdom + Radix + escritura tecla a tecla): en frío puede tardar varios segundos.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getPlansService: vi.fn(),
  createPlanService: vi.fn(),
  updatePlanService: vi.fn(),
  deletePlanService: vi.fn(),
}));
vi.mock("@/modules/admin/services/planService", () => service);

// La página también dibuja la tarjeta de descuentos por varios meses y el catálogo de funciones de la página de
// precios, que leen de los ajustes de plataforma.
const platformSettings = vi.hoisted(() => ({
  getBillingTermsService: vi.fn(),
  updateBillingTermsService: vi.fn(),
  getPricingFeaturesService: vi.fn(),
  createPricingFeatureService: vi.fn(),
  updatePricingFeatureService: vi.fn(),
  reorderPricingFeaturesService: vi.fn(),
  deletePricingFeatureService: vi.fn(),
}));
vi.mock("@/modules/admin/services/platformSettingsService", () => platformSettings);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import PlansPage from "@/app/(dashboard)/dashboard/plans/page";
import { makeAxiosError } from "../../../helpers/rbac";
import { makePlan, makePricingCatalog } from "../../../helpers/plans";
import { installFakePricingBackend } from "../../../helpers/pricingFeaturesBackend";

const free = makePlan({ id: 1, planType: "FREE", displayName: "Gratis", monthlyPriceArs: null, yearlyPriceArs: null });
const pro = makePlan({ id: 3, planType: "PRO", displayName: "Pro", active: true });
const enterprise = makePlan({ id: 4, planType: "ENTERPRISE", displayName: "Empresa", active: false });

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PlansPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const activeSwitch = () => screen.findByRole("switch", { name: "Activo" });

// Espera también al catálogo de funciones: sin él la lista de funciones no viaja al guardar.
const openEdit = async (ui: ReturnType<typeof userEvent.setup>, name: string) => {
  await ui.click(await screen.findByRole("button", { name: `Editar ${name}` }));
  await activeSwitch();
  await screen.findByRole("checkbox", { name: "Carta online con QR" });
};

const lastUpdate = () => {
  expect(service.updatePlanService).toHaveBeenCalledTimes(1);
  return service.updatePlanService.mock.calls[0][0] as Record<string, unknown>;
};

beforeEach(() => {
  vi.clearAllMocks();
  service.getPlansService.mockResolvedValue([enterprise, pro, free]);
  service.createPlanService.mockResolvedValue(pro);
  service.updatePlanService.mockResolvedValue(pro);
  service.deletePlanService.mockResolvedValue(undefined);
  installFakePricingBackend(platformSettings, makePricingCatalog());
  platformSettings.getBillingTermsService.mockResolvedValue({
    terms: [
      { months: 1, discountPercent: 0 },
      { months: 3, discountPercent: 5 },
      { months: 6, discountPercent: 10 },
      { months: 12, discountPercent: 20 },
    ],
  });
});

describe("PlansPage: listado", () => {
  it("dibuja el encabezado, la acción 'Nuevo plan' arriba y las filas ordenadas FREE, PRO, ENTERPRISE", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Planes" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo plan" })).toBeInTheDocument();
    expect(await screen.findByText("Pro", { selector: "td" })).toBeInTheDocument();
    const names = screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0].textContent);
    expect(names).toEqual(["Gratis", "Pro", "Empresa"]);
  });

  it("el subtítulo menciona los módulos incluidos", () => {
    renderPage();

    expect(
      screen.getByText("Los planes de suscripción: precios, límites, módulos incluidos, lo que dice la página de precios y si se pueden contratar.")
    ).toBeInTheDocument();
  });

  it("el estado de cada plan es una pastilla: Activo / Inactivo", async () => {
    renderPage();

    await screen.findByText("Pro", { selector: "td" });
    expect(within(screen.getByText("Pro", { selector: "td" }).closest("tr")!).getByText("Activo")).toBeInTheDocument();
    expect(
      within(screen.getByText("Empresa", { selector: "td" }).closest("tr")!).getByText("Inactivo")
    ).toBeInTheDocument();
  });

  it("cada acción de la fila es un botón de ícono con nombre accesible", async () => {
    renderPage();

    await screen.findByText("Pro", { selector: "td" });
    expect(screen.getByRole("button", { name: "Ver el detalle de Pro" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar Pro" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar Pro" })).toBeInTheDocument();
  });

  it("si la carga falla muestra el error con Reintentar, y reintenta", async () => {
    service.getPlansService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los planes.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Pro", { selector: "td" })).toBeInTheDocument();
  });

  it("sin planes muestra un estado vacío", async () => {
    service.getPlansService.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("Todavía no hay planes creados.")).toBeInTheDocument();
  });

  it("mientras carga, la tabla queda ocupada con filas de esqueleto", () => {
    service.getPlansService.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  });
});

// Antes la página sacaba `active` del cuerpo ("PlanDto never returns it"), así que el interruptor
// Activo no hacía nada al editar. Estos casos pasan por el manejador de guardado de la PÁGINA, no
// solo por el diálogo: lo que importa es lo que llega al servicio.
describe("PlansPage: editar manda `active` al servicio", () => {
  it("apagar el interruptor de un plan activo manda active=false (y nunca planType)", async () => {
    const ui = renderPage();
    await openEdit(ui, "Pro");

    await ui.click(await activeSwitch());
    await ui.click(screen.getByRole("button", { name: "Actualizar plan" }));

    await waitFor(() => expect(service.updatePlanService).toHaveBeenCalledTimes(1));
    const call = lastUpdate();
    expect(call).toHaveProperty("id", 3);
    expect(call).toHaveProperty("active", false);
    expect(call).not.toHaveProperty("planType");
  });

  it("encender el interruptor de un plan inactivo lo reactiva: manda active=true", async () => {
    const ui = renderPage();
    await openEdit(ui, "Empresa");

    await ui.click(await activeSwitch());
    await ui.click(screen.getByRole("button", { name: "Actualizar plan" }));

    await waitFor(() => expect(service.updatePlanService).toHaveBeenCalledTimes(1));
    expect(lastUpdate()).toMatchObject({ id: 4, active: true });
  });

  it("guardar sin tocar el interruptor conserva el estado: un plan inactivo no se reactiva solo", async () => {
    const ui = renderPage();
    await openEdit(ui, "Empresa");

    await ui.click(screen.getByRole("button", { name: "Actualizar plan" }));

    await waitFor(() => expect(service.updatePlanService).toHaveBeenCalledTimes(1));
    expect(lastUpdate()).toHaveProperty("active", false);
  });

  it("manda también los precios, los límites y el id del plan que se está editando", async () => {
    const ui = renderPage();
    await openEdit(ui, "Pro");

    await ui.click(screen.getByRole("button", { name: "Actualizar plan" }));

    await waitFor(() => expect(service.updatePlanService).toHaveBeenCalledTimes(1));
    expect(lastUpdate()).toEqual({
      id: 3,
      displayName: "Pro",
      description: "Plan profesional",
      maxMenuItems: 500,
      maxTables: 100,
      maxEmployees: 50,
      maxCategories: 100,
      maxMenus: 3,
      maxOptionGroups: 30,
      maxPromotions: 30,
      deliveryEnabled: true,
      manualOrdersOnly: false,
      monthlyPriceUsd: 9.99,
      yearlyPriceUsd: 99.9,
      monthlyPriceArs: 29900,
      yearlyPriceArs: 299000,
      recommended: false,
      sellable: true,
      pricingFeatures: ["QR", "KITCHEN", "TABLES"],
      supportOnboarding: "SESSION",
      supportWhatsapp: false,
      deliveryAddonPriceArs: null,
      invoicingAddonPriceArs: null,
      active: true,
    });
    // Saving without touching the modules does not send them: the backend replaces the whole list.
    expect(lastUpdate()).not.toHaveProperty("includedModules");
  });

  it("dejar el plan sin ningún módulo manda la lista vacía al servicio: no se descarta", async () => {
    const ui = renderPage();
    await openEdit(ui, "Pro");

    await ui.click(await screen.findByRole("switch", { name: "Pedidos y caja" }));
    await ui.click(screen.getByRole("button", { name: "Actualizar plan" }));

    await waitFor(() => expect(service.updatePlanService).toHaveBeenCalledTimes(1));
    const call = lastUpdate();
    expect(call).toHaveProperty("includedModules");
    expect(call.includedModules).toEqual([]);
  });

  it("un guardado exitoso produce un solo toast y cierra el diálogo", async () => {
    const ui = renderPage();
    await openEdit(ui, "Pro");

    await ui.click(screen.getByRole("button", { name: "Actualizar plan" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith("Plan actualizado");
    expect(toast.error).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("si el guardado falla el diálogo sigue abierto y la pantalla no suma un toast (lo muestra el interceptor)", async () => {
    service.updatePlanService.mockRejectedValueOnce(makeAxiosError(409, "Data integrity violation"));
    const ui = renderPage();
    await openEdit(ui, "Pro");

    await ui.click(screen.getByRole("button", { name: "Actualizar plan" }));

    await waitFor(() => expect(service.updatePlanService).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe("PlansPage: funciones de la página de precios", () => {
  const openManager = async (ui: ReturnType<typeof userEvent.setup>) => {
    await ui.click(screen.getByRole("button", { name: "Funciones de la página de precios" }));
    return within(await screen.findByRole("dialog", { name: "Funciones de la página de precios" }));
  };

  it("el encabezado tiene el botón que abre el administrador de funciones, sin abrir ningún plan", async () => {
    const ui = renderPage();

    const manager = await openManager(ui);

    expect(await manager.findByRole("textbox", { name: "Texto en español de «Carta online con QR»" })).toBeInTheDocument();
    expect(manager.getByText("Los cambios de texto se ven en todos los planes y en la página de precios al instante.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Actualizar plan" })).not.toBeInTheDocument();
  });

  it("eliminar una función vuelve a leer los planes (los que la tenían ya no la tienen) y dice de cuántos se quitó", async () => {
    const ui = renderPage();
    await screen.findByText("Pro", { selector: "td" });
    expect(service.getPlansService).toHaveBeenCalledTimes(1);
    const manager = await openManager(ui);

    await ui.click(await manager.findByRole("button", { name: "Eliminar «Carta online con QR»" }));
    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(platformSettings.deletePricingFeatureService).toHaveBeenCalledWith("QR"));
    await waitFor(() => expect(service.getPlansService).toHaveBeenCalledTimes(2));
    expect(await manager.findByText("«Carta online con QR» se eliminó y se quitó de 2 planes.")).toBeInTheDocument();
  });

  it("renombrar o reordenar no vuelve a leer los planes: ningún plan cambia", async () => {
    const ui = renderPage();
    await screen.findByText("Pro", { selector: "td" });
    const manager = await openManager(ui);

    const english = await manager.findByRole("textbox", { name: "Texto en inglés de «Carta online con QR»" });
    await ui.type(english, "!");
    await ui.click(manager.getByRole("button", { name: "Guardar cambios de «Carta online con QR»" }));
    await waitFor(() => expect(platformSettings.updatePricingFeatureService).toHaveBeenCalledTimes(1));
    await ui.click(await manager.findByRole("button", { name: "Bajar «Carta online con QR»" }));
    await waitFor(() => expect(platformSettings.reorderPricingFeaturesService).toHaveBeenCalledTimes(1));

    expect(service.getPlansService).toHaveBeenCalledTimes(1);
  });
});

describe("PlansPage: crear", () => {
  it("'Nuevo plan' abre el diálogo, avisa que cada tipo existe una sola vez, y crea con POST", async () => {
    const ui = renderPage();
    await screen.findByText("Pro", { selector: "td" });

    await ui.click(screen.getByRole("button", { name: "Nuevo plan" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/Cada tipo de plan existe una sola vez/)).toBeInTheDocument();

    await ui.click(dialog.getByRole("combobox", { name: "Tipo de plan" }));
    await ui.click(await screen.findByRole("option", { name: "BASIC" }));
    await ui.type(dialog.getByLabelText("Nombre"), "Basico");
    await ui.type(dialog.getByLabelText("Descripción"), "Plan basico");
    await ui.click(dialog.getByRole("button", { name: "Crear plan" }));

    await waitFor(() => expect(service.createPlanService).toHaveBeenCalledTimes(1));
    expect(service.createPlanService.mock.calls[0][0]).toMatchObject({
      planType: "BASIC",
      displayName: "Basico",
      active: true,
    });
    expect(service.updatePlanService).not.toHaveBeenCalled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Plan creado"));
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("crea el plan BASIC que solo carga pedidos a mano: manda la marca y solo Pedidos y caja", async () => {
    const ui = renderPage();
    await screen.findByText("Pro", { selector: "td" });

    await ui.click(screen.getByRole("button", { name: "Nuevo plan" }));
    const dialog = within(await screen.findByRole("dialog"));
    await ui.click(dialog.getByRole("combobox", { name: "Tipo de plan" }));
    await ui.click(await screen.findByRole("option", { name: "BASIC" }));
    await ui.type(dialog.getByLabelText("Nombre"), "Basico");
    await ui.type(dialog.getByLabelText("Descripción"), "Carga pedidos a mano");
    for (const module of ["Comandas y cocina", "Salón", "Mesas y mozos"]) {
      await ui.click(dialog.getByRole("switch", { name: module }));
    }
    await ui.click(dialog.getByRole("switch", { name: "Solo pedidos manuales" }));
    await ui.click(dialog.getByRole("button", { name: "Crear plan" }));

    await waitFor(() => expect(service.createPlanService).toHaveBeenCalledTimes(1));
    expect(service.createPlanService.mock.calls[0][0]).toMatchObject({
      planType: "BASIC",
      includedModules: ["ORDERS"],
      manualOrdersOnly: true,
    });
  });
});

describe("PlansPage: eliminar", () => {
  const openDelete = async (ui: ReturnType<typeof userEvent.setup>, name: string) => {
    await ui.click(await screen.findByRole("button", { name: `Eliminar ${name}` }));
    return within(await screen.findByRole("alertdialog"));
  };

  it("pide confirmación (antes era un toast), explica el límite y elimina con DELETE", async () => {
    const ui = renderPage();
    const dialog = await openDelete(ui, "Pro");

    expect(dialog.getByText("Se eliminará el plan Pro de forma permanente. Esta acción no se puede deshacer.")).toBeInTheDocument();
    expect(dialog.getByText(/apaga el interruptor «Activo»/)).toBeInTheDocument();
    expect(service.deletePlanService).not.toHaveBeenCalled();

    await ui.click(dialog.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(service.deletePlanService).toHaveBeenCalledWith(3));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Plan eliminado");
  });

  it("cancelar no elimina nada", async () => {
    const ui = renderPage();
    const dialog = await openDelete(ui, "Pro");

    await ui.click(dialog.getByRole("button", { name: "Cancelar" }));

    expect(service.deletePlanService).not.toHaveBeenCalled();
  });

  // El backend responde 409 "Data integrity violation" si una suscripción o un intento de pago usa el plan.
  it("si una suscripción usa el plan (409) explica en español que lo desactive, con un solo toast", async () => {
    service.deletePlanService.mockRejectedValueOnce(makeAxiosError(409, "Data integrity violation"));
    const ui = renderPage();
    const dialog = await openDelete(ui, "Pro");

    await ui.click(dialog.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/suscripciones o intentos de pago.*«Activo»/));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});
