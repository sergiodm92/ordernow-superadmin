import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Un diálogo adentro de otro, con el formulario del plan: en frío tarda.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getPricingFeaturesService: vi.fn(),
  createPricingFeatureService: vi.fn(),
  updatePricingFeatureService: vi.fn(),
  reorderPricingFeaturesService: vi.fn(),
  deletePricingFeatureService: vi.fn(),
}));
vi.mock("@/modules/admin/services/platformSettingsService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { PlanDialog } from "@/modules/admin/components/plans/PlanDialog";
import { makePlan, makePricingCatalog } from "../../../../helpers/plans";
import { installFakePricingBackend } from "../../../../helpers/pricingFeaturesBackend";

/**
 * El administrador de funciones se abre DESDE el formulario del plan, y los eventos de React suben por los
 * portales: un `<form>` o un botón de enviar adentro guardaría el plan sin querer. Estas pruebas abren el plan
 * de verdad y tocan todo lo que el administrador tiene, para comprobar que el plan nunca se guarda por eso.
 */
const renderPlan = (pricingFeatures = ["QR", "KITCHEN"]) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PlanDialog
        plan={makePlan({ pricingFeatures })}
        title="Editar plan"
        onSubmit={onSubmit}
        onClose={onClose}
        trigger={null}
      />
    </QueryClientProvider>
  );
  return { onSubmit, onClose, user: userEvent.setup() };
};

const openManager = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByRole("checkbox", { name: "Carta online con QR" });
  await user.click(screen.getByRole("button", { name: "Administrar funciones" }));
  return within(await screen.findByRole("dialog", { name: "Funciones de la página de precios" }));
};

beforeEach(() => {
  vi.clearAllMocks();
  installFakePricingBackend(service, makePricingCatalog());
});

describe("el botón Administrar funciones dentro del formulario del plan", () => {
  it("está en la sección de funciones, junto a su título, y abre el administrador encima del plan", async () => {
    const { user } = renderPlan();

    const group = await screen.findByRole("group", { name: "Qué incluye (lo que dice la página de precios)" });
    const button = within(group).getByRole("button", { name: "Administrar funciones" });
    expect(button).toHaveAttribute("type", "button");

    await user.click(button);

    const manager = await screen.findByRole("dialog", { name: "Funciones de la página de precios" });
    expect(within(manager).getByRole("textbox", { name: "Texto en español de «Carta online con QR»" })).toBeInTheDocument();
    // El plan sigue abierto debajo (Radix lo esconde a los lectores de pantalla mientras hay otro encima).
    expect(screen.getByText("Editar plan")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Pro");
  });

  it("al cerrarlo se vuelve al formulario del plan con lo que ya se había escrito", async () => {
    const { user } = renderPlan();
    await user.clear(await screen.findByLabelText("Nombre"));
    await user.type(screen.getByLabelText("Nombre"), "Pro Plus");

    const manager = await openManager(user);
    await user.click(manager.getByRole("button", { name: "Cerrar" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Funciones de la página de precios" })).not.toBeInTheDocument()
    );
    expect(screen.getByLabelText("Nombre")).toHaveValue("Pro Plus");
  });

  it("un rótulo cambiado en el administrador se ve enseguida en las casillas del plan, con su tilde", async () => {
    const { user } = renderPlan(["QR"]);
    const manager = await openManager(user);

    const spanish = await manager.findByRole("textbox", { name: "Texto en español de «Carta online con QR»" });
    await user.clear(spanish);
    await user.type(spanish, "Carta digital con QR");
    await user.click(manager.getByRole("button", { name: "Guardar cambios de «Carta online con QR»" }));
    await waitFor(() => expect(service.updatePricingFeatureService).toHaveBeenCalledTimes(1));
    await user.click(manager.getByRole("button", { name: "Cerrar" }));

    expect(await screen.findByRole("checkbox", { name: "Carta digital con QR" })).toBeChecked();
    expect(screen.queryByRole("checkbox", { name: "Carta online con QR" })).not.toBeInTheDocument();
  });

  it("una función agregada en el administrador aparece en el plan sin tildar", async () => {
    const { user } = renderPlan();
    const manager = await openManager(user);

    await user.type(await manager.findByRole("textbox", { name: "Nueva función en español" }), "Reportes de ventas");
    await user.type(manager.getByRole("textbox", { name: "Nueva función en inglés" }), "Sales reports");
    await user.click(manager.getByRole("button", { name: "Agregar" }));
    await waitFor(() => expect(service.createPricingFeatureService).toHaveBeenCalledTimes(1));
    await user.click(manager.getByRole("button", { name: "Cerrar" }));

    expect(await screen.findByRole("checkbox", { name: "Reportes de ventas" })).not.toBeChecked();
  });

  it("una función eliminada en el administrador sale del plan y no viaja al guardar", async () => {
    const { user, onSubmit } = renderPlan(["QR", "KITCHEN"]);
    const manager = await openManager(user);

    await user.click(await manager.findByRole("button", { name: "Eliminar «Cocina y caja en tiempo real»" }));
    const confirm = within(await screen.findByRole("alertdialog"));
    await user.click(confirm.getByRole("button", { name: "Eliminar" }));
    await waitFor(() => expect(service.deletePricingFeatureService).toHaveBeenCalledWith("KITCHEN"));
    await user.click(manager.getByRole("button", { name: "Cerrar" }));

    await waitFor(() =>
      expect(screen.queryByRole("checkbox", { name: "Cocina y caja en tiempo real" })).not.toBeInTheDocument()
    );
    await user.click(screen.getByRole("button", { name: "Actualizar plan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toHaveProperty("pricingFeatures", ["QR"]);
  });
});

describe("el administrador de funciones nunca guarda el plan", () => {
  it("escribir, apretar Enter y tocar todos sus botones no llama al guardado del plan ni lo cierra", async () => {
    const { user, onSubmit, onClose } = renderPlan();
    const manager = await openManager(user);

    // Una fila: escribir y guardar con Enter, y con el botón.
    const english = await manager.findByRole("textbox", { name: "Texto en inglés de «Carta online con QR»" });
    await user.type(english, "!{Enter}");
    await waitFor(() => expect(service.updatePricingFeatureService).toHaveBeenCalledTimes(1));
    const spanish = await manager.findByRole("textbox", { name: "Texto en español de «Carta online con QR»" });
    await user.type(spanish, " nueva");
    await user.click(manager.getByRole("button", { name: "Guardar cambios de «Carta online con QR»" }));
    await waitFor(() => expect(service.updatePricingFeatureService).toHaveBeenCalledTimes(2));

    // Una línea vacía + Enter: no hace nada (y menos guardar el plan).
    await user.clear(await manager.findByRole("textbox", { name: "Texto en español de «Carta online con QR nueva»" }));
    await user.keyboard("{Enter}");

    // Agregar, con Enter y con el botón.
    await user.type(manager.getByRole("textbox", { name: "Nueva función en español" }), "Reportes");
    await user.type(manager.getByRole("textbox", { name: "Nueva función en inglés" }), "Reports{Enter}");
    await waitFor(() => expect(service.createPricingFeatureService).toHaveBeenCalledTimes(1));
    await user.type(manager.getByRole("textbox", { name: "Nueva función en español" }), "Otra");
    await user.type(manager.getByRole("textbox", { name: "Nueva función en inglés" }), "Another");
    await user.click(manager.getByRole("button", { name: "Agregar" }));
    await waitFor(() => expect(service.createPricingFeatureService).toHaveBeenCalledTimes(2));

    // Ordenar.
    await user.click(await manager.findByRole("button", { name: "Bajar «Cocina y caja en tiempo real»" }));
    await waitFor(() => expect(service.reorderPricingFeaturesService).toHaveBeenCalledTimes(1));
    await user.click(await manager.findByRole("button", { name: "Subir «Cocina y caja en tiempo real»" }));
    await waitFor(() => expect(service.reorderPricingFeaturesService).toHaveBeenCalledTimes(2));

    // Eliminar: cancelar y confirmar.
    await user.click(await manager.findByRole("button", { name: "Eliminar «Promociones y descuentos»" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await user.click(await manager.findByRole("button", { name: "Eliminar «Promociones y descuentos»" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Eliminar" }));
    await waitFor(() => expect(service.deletePricingFeatureService).toHaveBeenCalledTimes(1));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Funciones de la página de precios" })).toBeInTheDocument();
    expect(screen.getByText("Editar plan")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Pro");
  });

  it("tampoco con la lectura caída: Reintentar no guarda el plan", async () => {
    service.getPricingFeaturesService.mockRejectedValueOnce(new Error("Request failed"));
    service.getPricingFeaturesService.mockRejectedValueOnce(new Error("Request failed"));
    const { user, onSubmit } = renderPlan();
    await screen.findByText("No se pudieron cargar las funciones de la página de precios.");

    await user.click(screen.getByRole("button", { name: "Administrar funciones" }));
    const manager = within(await screen.findByRole("dialog", { name: "Funciones de la página de precios" }));
    await user.click(await manager.findByRole("button", { name: "Reintentar" }));

    expect(await manager.findByRole("textbox", { name: "Texto en español de «Carta online con QR»" })).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("no hay ningún <form> adentro del administrador y todos sus botones son de tipo button", async () => {
    const { user } = renderPlan();
    await openManager(user);
    const dialog = await screen.findByRole("dialog", { name: "Funciones de la página de precios" });
    await screen.findByRole("textbox", { name: "Texto en español de «Carta online con QR»" });

    expect(dialog.querySelector("form")).toBeNull();
    const buttons = Array.from(dialog.querySelectorAll("button"));
    expect(buttons.length).toBeGreaterThan(20);
    for (const button of buttons) {
      expect(button, button.getAttribute("aria-label") ?? button.textContent ?? "").toHaveAttribute("type", "button");
    }

    await user.click(screen.getByRole("button", { name: "Eliminar «Carta online con QR»" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm.querySelector("form")).toBeNull();
    for (const button of Array.from(confirm.querySelectorAll("button"))) {
      expect(button).toHaveAttribute("type", "button");
    }
  });

  it("el botón que lo abre es de tipo button (no guarda el plan al abrirlo)", async () => {
    const { user, onSubmit } = renderPlan();

    await openManager(user);

    expect(onSubmit).not.toHaveBeenCalled();
  });
});
