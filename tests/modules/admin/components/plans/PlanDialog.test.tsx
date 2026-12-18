import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";

// El formulario lee el catálogo de funciones de la página de precios (lo edita el backend): acá es un servicio de mentira.
const platformSettings = vi.hoisted(() => ({
  getPricingFeaturesService: vi.fn(),
}));
vi.mock("@/modules/admin/services/platformSettingsService", () => platformSettings);

import { PlanDialog } from "@/modules/admin/components/plans/PlanDialog";
import type { Plan } from "@/modules/admin/types/plan";
import {
  ARS_PRICE_MESSAGES,
  LIMIT_MESSAGES,
  MODULES_MESSAGES,
  USD_PRICE_MESSAGES,
} from "@/modules/admin/validations/planValidation";
import { makePlan, makePricingCatalog, makePricingFeature } from "../../../../helpers/plans";

// El formulario es grande (jsdom + Radix + escritura tecla a tecla): el primer caso puede tardar
// varios segundos en frío, y el límite por defecto (5 s) lo dejaría al borde de fallar.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

beforeEach(() => {
  platformSettings.getPricingFeaturesService.mockResolvedValue(makePricingCatalog());
});

afterEach(() => {
  vi.clearAllMocks();
});

const renderWithClient = (ui: ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

/** Se abre como lo hace la página de planes: con el plan a editar y sin disparador. */
const renderEdit = (plan: Plan = makePlan(), plans: Plan[] = []) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onClose = vi.fn();
  renderWithClient(
    <PlanDialog plans={plans} plan={plan} title="Editar plan" onSubmit={onSubmit} onClose={onClose} trigger={null} />
  );
  return { onSubmit, onClose, user: userEvent.setup() };
};

const renderCreate = () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  renderWithClient(<PlanDialog title="Crear plan" onSubmit={onSubmit} trigger={<button>Abrir</button>} />);
  return { onSubmit, user: userEvent.setup() };
};

/** Una función del catálogo, tildada o no: aparece cuando el catálogo ya se leyó. */
const featureBox = (label: string) => screen.findByRole("checkbox", { name: label });

/**
 * Guardar la edición. Espera a que el catálogo esté leído: sin él la lista de funciones no viaja (ver
 * `buildUpdatePlanPayload`) y el cuerpo dependería de qué tan rápido llegó la lectura.
 */
const submitEdit = async (user: ReturnType<typeof userEvent.setup>) => {
  await featureBox("Carta online con QR");
  await user.click(screen.getByRole("button", { name: "Actualizar plan" }));
};

const lastPayload = (onSubmit: ReturnType<typeof vi.fn>) => {
  expect(onSubmit).toHaveBeenCalledTimes(1);
  return onSubmit.mock.calls[0][0] as Record<string, unknown>;
};

describe("PlanDialog en modo edición", () => {
  it("muestra el tipo de plan de solo lectura", async () => {
    renderEdit(makePlan({ planType: "PRO" }));

    const type = await screen.findByLabelText("Tipo de plan");
    expect(type).toBeDisabled();
    expect(type).toHaveValue("PRO");
    expect(screen.getByText("El tipo de un plan no se puede cambiar.")).toBeInTheDocument();
  });

  it("no ofrece el selector de tipo", async () => {
    renderEdit();

    await screen.findByLabelText("Tipo de plan");
    expect(screen.queryByRole("combobox", { name: "Tipo de plan" })).not.toBeInTheDocument();
  });

  it("al guardar llama a onSubmit sin planType", async () => {
    const { onSubmit, user } = renderEdit();

    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const payload = lastPayload(onSubmit);
    expect(payload).not.toHaveProperty("planType");
    expect(Object.keys(payload)).not.toContain("planType");
  });

  it("guardar sin tocar nada conserva todos los campos del plan", async () => {
    const { onSubmit, user } = renderEdit(
      makePlan({ maxTables: -1, monthlyPriceArs: 29900, yearlyPriceArs: null })
    );

    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toEqual({
      displayName: "Pro",
      description: "Plan profesional",
      maxMenuItems: 500,
      maxTables: -1,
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
      yearlyPriceArs: null,
      recommended: false,
      sellable: true,
      pricingFeatures: ["QR", "KITCHEN", "TABLES"],
      supportOnboarding: "SESSION",
      supportWhatsapp: false,
      deliveryAddonPriceArs: null,
      invoicingAddonPriceArs: null,
      active: true,
    });
  });

  it("cierra el diálogo y avisa con onClose cuando el guardado sale bien", async () => {
    const { onSubmit, onClose, user } = renderEdit();

    await submitEdit(user);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("si el guardado falla, el diálogo sigue abierto", async () => {
    const { onSubmit, onClose, user } = renderEdit();
    onSubmit.mockRejectedValueOnce(new Error("boom"));

    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("PlanDialog: precios en ARS", () => {
  it("muestra los campos en ARS y rotula el USD como referencia", async () => {
    renderEdit();

    expect(await screen.findByLabelText("Precio mensual (ARS)")).toHaveValue("29900");
    expect(screen.getByLabelText("Precio anual (ARS)")).toHaveValue("299000");
    expect(screen.getByLabelText("Precio mensual (USD, referencia)")).toHaveValue(9.99);
    expect(screen.getByLabelText("Precio anual (USD, referencia)")).toHaveValue(99.9);
  });

  it("avisa que los precios nuevos rigen para suscripciones nuevas y que sin precio no se compra", async () => {
    renderEdit();

    const notice = await screen.findByRole("note");
    expect(notice).toHaveTextContent(/precios nuevos rigen para las suscripciones nuevas/i);
    expect(notice).toHaveTextContent(/suscripciones activas conservan el monto/i);
    expect(notice).toHaveTextContent(/sin precio en ARS.*no se puede comprar con Mercado Pago/i);
  });

  it("un plan sin precios muestra los campos vacíos", async () => {
    renderEdit(makePlan({ monthlyPriceArs: null, yearlyPriceArs: null }));

    expect(await screen.findByLabelText("Precio mensual (ARS)")).toHaveValue("");
    expect(screen.getByLabelText("Precio anual (ARS)")).toHaveValue("");
  });

  it("guarda el precio nuevo como entero", async () => {
    const { onSubmit, user } = renderEdit();
    const monthly = await screen.findByLabelText("Precio mensual (ARS)");

    await user.clear(monthly);
    await user.type(monthly, "49900");
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const payload = lastPayload(onSubmit);
    expect(payload).toMatchObject({ monthlyPriceArs: 49900, yearlyPriceArs: 299000 });
    expect(typeof payload.monthlyPriceArs).toBe("number");
  });

  it("ignora los espacios que sobran alrededor del precio", async () => {
    const { onSubmit, user } = renderEdit();
    const monthly = await screen.findByLabelText("Precio mensual (ARS)");

    await user.clear(monthly);
    await user.type(monthly, "  49900 ");
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("monthlyPriceArs", 49900);
  });

  it("vaciar un precio lo manda como null (el backend lo borra)", async () => {
    const { onSubmit, user } = renderEdit();

    await user.clear(await screen.findByLabelText("Precio anual (ARS)"));
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const payload = lastPayload(onSubmit);
    expect(payload).toHaveProperty("yearlyPriceArs", null);
    expect(payload).toHaveProperty("monthlyPriceArs", 29900);
  });

  it("es un campo de texto numérico, no un type=number que lea mal los puntos", async () => {
    renderEdit();

    const monthly = await screen.findByLabelText("Precio mensual (ARS)");
    expect(monthly).toHaveAttribute("type", "text");
    expect(monthly).toHaveAttribute("inputmode", "numeric");
  });

  it("rechaza un precio con decimales y no llama a onSubmit", async () => {
    const { onSubmit, user } = renderEdit();
    const monthly = await screen.findByLabelText("Precio mensual (ARS)");

    await user.clear(monthly);
    await user.type(monthly, "49.5");
    await submitEdit(user);

    expect(await screen.findByText(ARS_PRICE_MESSAGES.format)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  // Antes: type=number leía "50.000" como 50 y se guardaba $ 50 (mil veces menos) sin ningún aviso.
  it.each([
    ["50.000", "con punto de miles"],
    ["1.000.000", "con dos puntos de miles"],
    ["10,000", "con coma de miles"],
    ["50.000,00", "con miles y decimales al estilo es-AR"],
    ["$ 50.000", "con el símbolo $ (así se ve en la tabla)"],
    ["1e3", "en notación científica"],
  ])("rechaza %s (%s) en vez de guardarlo mal leído", async (typed) => {
    const { onSubmit, user } = renderEdit();
    const monthly = await screen.findByLabelText("Precio mensual (ARS)");

    await user.clear(monthly);
    await user.type(monthly, typed);
    await submitEdit(user);

    expect(await screen.findByText(ARS_PRICE_MESSAGES.format)).toBeInTheDocument();
    expect(monthly).toHaveValue(typed);
    expect(monthly).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rechaza un precio pegado con el formato de la tabla", async () => {
    const { onSubmit, user } = renderEdit();
    const yearly = await screen.findByLabelText("Precio anual (ARS)");

    await user.clear(yearly);
    await user.click(yearly);
    await user.paste("$ 299.000");
    await submitEdit(user);

    expect(await screen.findByText(ARS_PRICE_MESSAGES.format)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("debajo del campo dice cómo se va a guardar el precio", async () => {
    const { user } = renderEdit(makePlan({ monthlyPriceArs: null, yearlyPriceArs: null }));
    const monthly = await screen.findByLabelText("Precio mensual (ARS)");

    expect(screen.queryByText(/Se guardará como/)).not.toBeInTheDocument();
    await user.type(monthly, "50000");

    expect(await screen.findByText("Se guardará como $ 50.000")).toBeInTheDocument();
  });

  it("no dice cómo se guarda un precio que no es válido", async () => {
    const { user } = renderEdit(makePlan({ monthlyPriceArs: null, yearlyPriceArs: null }));
    const monthly = await screen.findByLabelText("Precio mensual (ARS)");

    await user.type(monthly, "50.000");

    expect(screen.queryByText(/Se guardará como/)).not.toBeInTheDocument();
  });

  it("la ayuda del campo pide solo números, sin puntos ni comas", async () => {
    renderEdit();

    await screen.findByLabelText("Precio mensual (ARS)");
    expect(screen.getAllByText(/Solo números, sin puntos ni comas/).length).toBeGreaterThan(0);
  });

  it("rechaza 0: el mínimo es $ 1", async () => {
    const { onSubmit, user } = renderEdit();
    const yearly = await screen.findByLabelText("Precio anual (ARS)");

    await user.clear(yearly);
    await user.type(yearly, "0");
    await submitEdit(user);

    expect(await screen.findByText(ARS_PRICE_MESSAGES.min)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rechaza un negativo", async () => {
    const { onSubmit, user } = renderEdit();
    const yearly = await screen.findByLabelText("Precio anual (ARS)");

    await user.clear(yearly);
    await user.type(yearly, "-500");
    await submitEdit(user);

    expect(await screen.findByText(ARS_PRICE_MESSAGES.format)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("acepta el tope del backend ($ 99.999.999) y rechaza un peso más", async () => {
    const { onSubmit, user } = renderEdit();
    const monthly = await screen.findByLabelText("Precio mensual (ARS)");

    await user.clear(monthly);
    await user.type(monthly, "100000000");
    await submitEdit(user);
    expect(await screen.findByText(/no puede superar \$ 99\.999\.999/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.clear(monthly);
    await user.type(monthly, "99999999");
    await submitEdit(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("monthlyPriceArs", 99_999_999);
  });
});

describe("PlanDialog: descripción", () => {
  it("muestra un contador de caracteres sobre 255", async () => {
    renderEdit(makePlan({ description: "Plan profesional" }));

    expect(await screen.findByText("16/255")).toBeInTheDocument();
  });

  it("rechaza más de 255 caracteres con un mensaje y no llama a onSubmit", async () => {
    const { onSubmit, user } = renderEdit();
    const description = await screen.findByLabelText("Descripción");

    fireEvent.change(description, { target: { value: "a".repeat(256) } });
    expect(screen.getByText("256/255")).toBeInTheDocument();
    await submitEdit(user);

    expect(
      await screen.findByText("La descripción no puede superar los 255 caracteres")
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("acepta exactamente 255 caracteres", async () => {
    const { onSubmit, user } = renderEdit();
    const description = await screen.findByLabelText("Descripción");

    fireEvent.change(description, { target: { value: "a".repeat(255) } });
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit).description).toBe("a".repeat(255));
  });

  it("el contador está asociado al campo: un lector de pantalla lo anuncia como su descripción", async () => {
    renderEdit(makePlan({ description: "Plan profesional" }));

    const description = await screen.findByLabelText("Descripción");
    expect(description).toHaveAccessibleDescription("16/255");
  });
});

describe("PlanDialog: estado activo", () => {
  const activeSwitch = () => screen.findByRole("switch", { name: "Activo" });

  it("un plan inactivo se abre con el interruptor apagado y guardar no lo reactiva", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ active: false }));

    expect(await activeSwitch()).toHaveAttribute("aria-checked", "false");
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("active", false);
  });

  it("un plan activo se abre con el interruptor encendido y guardar no lo desactiva", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ active: true }));

    expect(await activeSwitch()).toHaveAttribute("aria-checked", "true");
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("active", true);
  });

  it("el interruptor reactiva un plan inactivo", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ active: false }));

    await user.click(await activeSwitch());
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("active", true);
  });

  it("el interruptor desactiva un plan activo", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ active: true }));

    await user.click(await activeSwitch());
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("active", false);
  });

  it("un plan sin dato de `active` no cambia de estado si nadie toca el interruptor", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ active: undefined }));

    expect(await activeSwitch()).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText(/No se pudo leer el estado actual del plan/)).toBeInTheDocument();
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).not.toHaveProperty("active");
  });

  it("en un plan sin dato, el interruptor sí fija el estado elegido", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ active: undefined }));

    await user.click(await activeSwitch());
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("active", true);
  });
});

/** El bloque de un límite ("Mesas", "Empleados"...): su tilde "Ilimitado" y su número. */
const limitBlock = async (label: string): Promise<HTMLElement> =>
  (await screen.findByText(label)).closest("div")!.parentElement!;

describe("PlanDialog: límites ilimitados", () => {
  it("un límite en -1 se abre como ilimitado y se guarda como -1", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ maxTables: -1 }));

    const tables = await limitBlock("Mesas");
    expect(within(tables).getByRole("checkbox")).toBeChecked();
    expect(within(tables).queryByRole("spinbutton")).not.toBeInTheDocument();
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("maxTables", -1);
  });

  it("un límite vacío no frena el guardado si el tilde Ilimitado está puesto", async () => {
    const { onSubmit, user } = renderEdit();

    const tables = await limitBlock("Mesas");
    await user.clear(within(tables).getByRole("spinbutton"));
    await user.click(within(tables).getByRole("checkbox"));
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("maxTables", -1);
  });
});

describe("PlanDialog: límites numéricos", () => {
  const spinbutton = async (label: string) => within(await limitBlock(label)).getByRole("spinbutton");

  it("vaciar un límite no lo convierte en 0: queda vacío, con un mensaje, y no se guarda", async () => {
    const { onSubmit, user } = renderEdit();
    const input = await spinbutton("Ítems del menú");

    await user.clear(input);
    expect(input).toHaveValue(null);
    await submitEdit(user);

    expect(await screen.findByText(LIMIT_MESSAGES.required)).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  // Antes: vaciar el campo lo ponía en 0 y React reescribía el texto, así que al escribir 100
  // quedaba "0100" (en el navegador, un "9." intermedio se leía vacío y perdía los dígitos).
  it("al borrar y escribir un número, el texto del campo es justo lo que se escribió", async () => {
    const { onSubmit, user } = renderEdit();
    const input = (await spinbutton("Ítems del menú")) as HTMLInputElement;

    await user.clear(input);
    await user.type(input, "100");

    expect(input.value).toBe("100");
    await submitEdit(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("maxMenuItems", 100);
  });

  it("rechaza un límite negativo (no es lo mismo que ilimitado)", async () => {
    const { onSubmit, user } = renderEdit();
    const input = await spinbutton("Empleados");

    await user.clear(input);
    await user.type(input, "-1");
    await submitEdit(user);

    expect(await screen.findByText(LIMIT_MESSAGES.min)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rechaza un límite con decimales", async () => {
    const { onSubmit, user } = renderEdit();
    const input = await spinbutton("Categorías");

    await user.clear(input);
    await user.type(input, "2.5");
    await submitEdit(user);

    expect(await screen.findByText(LIMIT_MESSAGES.integer)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rechaza un límite que no entra en la base de datos (más de 2.147.483.647)", async () => {
    const { onSubmit, user } = renderEdit();
    const input = await spinbutton("Promociones");

    await user.clear(input);
    await user.type(input, "2147483648");
    await submitEdit(user);

    expect(await screen.findByText(/no puede superar 2\.147\.483\.647/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("acepta el 0 y el máximo que entra en la base de datos", async () => {
    const { onSubmit, user } = renderEdit();
    const items = await spinbutton("Ítems del menú");
    const groups = await spinbutton("Grupos de opciones");

    await user.clear(items);
    await user.type(items, "0");
    await user.clear(groups);
    await user.type(groups, "2147483647");
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({ maxMenuItems: 0, maxOptionGroups: 2_147_483_647 });
  });
});

describe("PlanDialog: límite de cartas", () => {
  const spinbutton = async () => within(await limitBlock("Cartas")).getByRole("spinbutton");

  it("está entre los límites, con el número del plan y su tilde Ilimitado", async () => {
    renderEdit(makePlan({ maxMenus: 3 }));

    const block = await limitBlock("Cartas");
    expect(within(block).getByRole("spinbutton")).toHaveValue(3);
    expect(within(block).getByRole("checkbox", { name: "Cartas: ilimitado" })).not.toBeChecked();
    const limits = screen.getByText("Límites").parentElement!;
    expect(limits).toContainElement(block);
  });

  it("un plan con -1 se abre como ilimitado y se guarda como -1", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ maxMenus: -1 }));

    const block = await limitBlock("Cartas");
    expect(within(block).getByRole("checkbox")).toBeChecked();
    expect(within(block).queryByRole("spinbutton")).not.toBeInTheDocument();
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("maxMenus", -1);
  });

  it("el tilde Ilimitado lo manda como -1 aunque el número estuviera vacío", async () => {
    const { onSubmit, user } = renderEdit();

    const block = await limitBlock("Cartas");
    await user.clear(within(block).getByRole("spinbutton"));
    await user.click(within(block).getByRole("checkbox"));
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("maxMenus", -1);
  });

  it.each(["0", "1", "50"])("guarda el %s escrito", async (typed) => {
    const { onSubmit, user } = renderEdit();
    const input = await spinbutton();

    await user.clear(input);
    await user.type(input, typed);
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("maxMenus", Number(typed));
  });

  it.each([
    ["1.5", LIMIT_MESSAGES.integer],
    ["-2", LIMIT_MESSAGES.min],
    ["-1", LIMIT_MESSAGES.min],
  ])("rechaza %s con el mensaje del límite y no guarda", async (typed, message) => {
    const { onSubmit, user } = renderEdit();
    const input = await spinbutton();

    await user.clear(input);
    await user.type(input, typed);
    await submitEdit(user);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("vaciar el campo queda vacío, con un mensaje, y no se guarda", async () => {
    const { onSubmit, user } = renderEdit();
    const input = await spinbutton();

    await user.clear(input);
    expect(input).toHaveValue(null);
    await submitEdit(user);

    expect(await screen.findByText(LIMIT_MESSAGES.required)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("en el alta se manda con los demás límites", async () => {
    const { onSubmit, user } = renderCreate();

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
    await user.click(await screen.findByRole("option", { name: "FREE" }));
    await user.type(screen.getByLabelText("Nombre"), "Gratis");
    await user.type(screen.getByLabelText("Descripción"), "Solo la carta online");
    const input = within(await limitBlock("Cartas")).getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "1");
    await user.click(screen.getByRole("button", { name: "Crear plan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({ planType: "FREE", maxMenus: 1 });
  });
});

describe("PlanDialog: precios en USD (referencia)", () => {
  it("vaciar el precio no lo convierte en 0: queda vacío, con un mensaje, y no se guarda", async () => {
    const { onSubmit, user } = renderEdit();
    const monthly = await screen.findByLabelText("Precio mensual (USD, referencia)");

    await user.clear(monthly);
    expect(monthly).toHaveValue(null);
    await submitEdit(user);

    expect(await screen.findByText(USD_PRICE_MESSAGES.required)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("guarda exactamente el precio escrito, con decimales", async () => {
    const { onSubmit, user } = renderEdit();
    const yearly = (await screen.findByLabelText("Precio anual (USD, referencia)")) as HTMLInputElement;

    await user.clear(yearly);
    await user.type(yearly, "12.5");

    expect(yearly.value).toBe("12.5");
    await submitEdit(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("yearlyPriceUsd", 12.5);
  });

  it("rechaza un precio negativo", async () => {
    const { onSubmit, user } = renderEdit();
    const monthly = await screen.findByLabelText("Precio mensual (USD, referencia)");

    await user.clear(monthly);
    await user.type(monthly, "-5");
    await submitEdit(user);

    expect(await screen.findByText(USD_PRICE_MESSAGES.min)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rechaza un precio que no entra en la base de datos (USD 100.000.000 o más)", async () => {
    const { onSubmit, user } = renderEdit();
    const monthly = await screen.findByLabelText("Precio mensual (USD, referencia)");

    await user.clear(monthly);
    await user.type(monthly, "100000000");
    await submitEdit(user);

    expect(await screen.findByText(USD_PRICE_MESSAGES.max)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("PlanDialog: guardando", () => {
  /** Un onSubmit que no termina hasta que el test lo decide. */
  const renderSlowEdit = () => {
    const rendered = renderEdit();
    let finish!: () => void;
    rendered.onSubmit.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      })
    );
    return { ...rendered, finish: () => finish() };
  };

  it("mientras guarda, el botón queda deshabilitado y dice que está guardando", async () => {
    const { user, finish } = renderSlowEdit();

    await submitEdit(user);

    expect(await screen.findByRole("button", { name: "Guardando..." })).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("un doble clic manda un solo guardado", async () => {
    const { onSubmit, user, finish } = renderSlowEdit();

    await user.dblClick(screen.getByRole("button", { name: "Actualizar plan" }));
    await screen.findByRole("button", { name: "Guardando..." });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    finish();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("si el guardado falla, el botón vuelve a estar disponible para reintentar", async () => {
    const { onSubmit, user } = renderEdit();
    onSubmit.mockRejectedValueOnce(new Error("boom"));

    await submitEdit(user);

    const retry = await screen.findByRole("button", { name: "Actualizar plan" });
    expect(retry).toBeEnabled();
  });
});

describe("PlanDialog en modo alta", () => {
  it("ofrece el selector de tipo y exige elegir uno", async () => {
    const { onSubmit, user } = renderCreate();

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    expect(await screen.findByLabelText("Tipo de plan")).toBeEnabled();
    expect(screen.getByRole("combobox", { name: "Tipo de plan" })).toBeInTheDocument();

    await user.type(screen.getByLabelText("Nombre"), "Basic");
    await user.type(screen.getByLabelText("Descripción"), "Plan basico");
    await user.click(screen.getByRole("button", { name: "Crear plan" }));

    expect(await screen.findByText("El tipo de plan es requerido")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("crea un plan con planType, sin precios ARS (null) y activo", async () => {
    const { onSubmit, user } = renderCreate();

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
    await user.click(await screen.findByRole("option", { name: "BASIC" }));
    await user.type(screen.getByLabelText("Nombre"), "Basic");
    await user.type(screen.getByLabelText("Descripción"), "Plan basico");
    await user.click(screen.getByRole("button", { name: "Crear plan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const payload = lastPayload(onSubmit);
    expect(payload).toMatchObject({
      planType: "BASIC",
      displayName: "Basic",
      description: "Plan basico",
      monthlyPriceArs: null,
      yearlyPriceArs: null,
      active: true,
    });
  });

  it("ofrece los cinco tipos en orden de nivel, con BASIC debajo de LIGHT", async () => {
    const { user } = renderCreate();

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));

    const options = (await screen.findAllByRole("option")).map((option) => option.textContent);
    expect(options).toEqual(["FREE", "BASIC", "LIGHT", "PRO", "ENTERPRISE"]);
  });

  it("nace a la venta, sin recomendar, con todas las funciones del catálogo, sin soporte y sin extras", async () => {
    const { onSubmit, user } = renderCreate();

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await featureBox("Carta online con QR");
    await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
    await user.click(await screen.findByRole("option", { name: "LIGHT" }));
    await user.type(screen.getByLabelText("Nombre"), "Light");
    await user.type(screen.getByLabelText("Descripción"), "Plan light");
    await user.click(screen.getByRole("button", { name: "Crear plan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({
      planType: "LIGHT",
      recommended: false,
      sellable: true,
      pricingFeatures: ["QR", "KITCHEN", "TABLES", "OPTIONS", "PROMOTIONS", "PAYMENTS", "BRAND", "ACCOUNTS", "SPLIT"],
      supportOnboarding: null,
      supportWhatsapp: false,
      deliveryAddonPriceArs: null,
      invoicingAddonPriceArs: null,
    });
  });

  it("las casillas de funciones nacen todas tildadas, también una función nueva del catálogo, y se pueden destildar", async () => {
    platformSettings.getPricingFeaturesService.mockResolvedValue([
      ...makePricingCatalog(),
      makePricingFeature({ code: "REPORTES_DE_VENTAS", labelEs: "Reportes de ventas", labelEn: "Sales reports", displayOrder: 9 }),
    ]);
    const { onSubmit, user } = renderCreate();

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await featureBox("Reportes de ventas");
    const features = within(
      screen.getByRole("group", { name: "Qué incluye (lo que dice la página de precios)" })
    ).getAllByRole("checkbox");
    expect(features).toHaveLength(10);
    await waitFor(() => features.forEach((box) => expect(box).toBeChecked()));

    await user.click(await featureBox("Reportes de ventas"));
    expect(await featureBox("Reportes de ventas")).not.toBeChecked();
    await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
    await user.click(await screen.findByRole("option", { name: "LIGHT" }));
    await user.type(screen.getByLabelText("Nombre"), "Light");
    await user.type(screen.getByLabelText("Descripción"), "Plan light");
    await user.click(screen.getByRole("button", { name: "Crear plan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit).pricingFeatures).toEqual(makePricingCatalog().map((feature) => feature.code));
  });

  it("crea un plan con precios en ARS", async () => {
    const { onSubmit, user } = renderCreate();

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
    await user.click(await screen.findByRole("option", { name: "PRO" }));
    await user.type(screen.getByLabelText("Nombre"), "Pro");
    await user.type(screen.getByLabelText("Descripción"), "Plan pro");
    await user.type(screen.getByLabelText("Precio mensual (ARS)"), "29900");
    await user.type(screen.getByLabelText("Precio anual (ARS)"), "299000");
    await user.click(screen.getByRole("button", { name: "Crear plan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({
      planType: "PRO",
      monthlyPriceArs: 29900,
      yearlyPriceArs: 299000,
    });
  });

  it("offers LIGHT between BASIC and PRO and creates a LIGHT plan", async () => {
    const { onSubmit, user } = renderCreate();

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["FREE", "BASIC", "LIGHT", "PRO", "ENTERPRISE"]);
    await user.click(screen.getByRole("option", { name: "LIGHT" }));
    await user.type(screen.getByLabelText("Nombre"), "Light");
    await user.type(screen.getByLabelText("Descripción"), "Plan de entrada");
    await user.click(screen.getByRole("button", { name: "Crear plan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({ planType: "LIGHT", displayName: "Light", active: true });
  });

  it("crea un plan inactivo si se apaga el interruptor Activo", async () => {
    const { onSubmit, user } = renderCreate();

    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
    await user.click(await screen.findByRole("option", { name: "BASIC" }));
    await user.type(screen.getByLabelText("Nombre"), "Basic");
    await user.type(screen.getByLabelText("Descripción"), "Plan basico");
    await user.click(screen.getByRole("switch", { name: "Activo" }));
    await user.click(screen.getByRole("button", { name: "Crear plan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("active", false);
  });
});

describe("PlanDialog: módulos incluidos", () => {
  const ORDERS = "Pedidos y caja";
  const KITCHEN = "Comandas y cocina";
  const SALON = "Salón";
  const TABLES = "Mesas y mozos";
  const DEPENDENT = [KITCHEN, SALON, TABLES];
  const moduleSwitch = (label: string) => screen.findByRole("switch", { name: label });
  const expectChecked = async (expected: Record<string, boolean>) => {
    for (const [label, checked] of Object.entries(expected)) {
      expect(await moduleSwitch(label), label).toHaveAttribute("aria-checked", String(checked));
    }
  };

  /** Opens the create dialog and fills what the form requires: the type, the name and the description. */
  const fillCreateForm = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
    await user.click(await screen.findByRole("option", { name: "BASIC" }));
    await user.type(screen.getByLabelText("Nombre"), "Basic");
    await user.type(screen.getByLabelText("Descripción"), "Plan basico");
  };
  const submitCreate = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: "Crear plan" }));

  it("muestra los cuatro módulos, Pedidos y caja primero, con su ayuda", async () => {
    renderEdit();

    const group = await screen.findByRole("group", { name: "Módulos incluidos" });
    const switches = within(group).getAllByRole("switch");
    expect(switches).toHaveLength(4);
    [ORDERS, KITCHEN, SALON, TABLES].forEach((label, index) => expect(switches[index]).toHaveAccessibleName(label));
    expect(
      within(group).getByText(
        "Tomar, cobrar y seguir pedidos, y la caja. Comandas y cocina, Salón y Mesas y mozos lo necesitan"
      )
    ).toBeInTheDocument();
    expect(within(group).getByText(/KDS, comandas y áreas de producción/)).toBeInTheDocument();
    expect(within(group).getByText(/Plano del salón y seguimiento de ocupación/)).toBeInTheDocument();
    expect(within(group).getByText(/Mesas, mozos, QR de mesa y pedidos desde la mesa/)).toBeInTheDocument();
    expect(within(group).getAllByText(/Requiere Pedidos y caja/)).toHaveLength(3);
  });

  it("avisa qué pasa con lo que no se incluye y que sin ningún módulo el plan es solo carta online", async () => {
    renderEdit();

    const group = await screen.findByRole("group", { name: "Módulos incluidos" });
    expect(group).toHaveAccessibleDescription(
      /se oculta en el panel del restaurante y no genera datos \(pedidos, comandas, mesas\.\.\.\)/
    );
    expect(group).toHaveAccessibleDescription(/el plan es solo la carta online/);
    expect(within(group).queryByText(/El backend no informó los módulos/)).not.toBeInTheDocument();
  });

  it("el grupo va entre los límites y el interruptor de delivery", async () => {
    renderEdit();

    const group = await screen.findByRole("group", { name: "Módulos incluidos" });
    const lastLimit = screen.getByLabelText("Promociones");
    const delivery = screen.getByRole("switch", { name: "Delivery" });
    expect(lastLimit.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(group.compareDocumentPosition(delivery) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  describe("en el alta", () => {
    it("un plan nuevo arranca con los cuatro módulos incluidos y guarda los cuatro", async () => {
      const { onSubmit, user } = renderCreate();

      await fillCreateForm(user);
      await expectChecked({ [ORDERS]: true, [KITCHEN]: true, [SALON]: true, [TABLES]: true });
      await submitCreate(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("includedModules", ["ORDERS", "KITCHEN", "SALON", "TABLES"]);
    });

    it("guarda exactamente los módulos que se dejaron incluidos", async () => {
      const { onSubmit, user } = renderCreate();

      await fillCreateForm(user);
      await user.click(await moduleSwitch(KITCHEN));
      await user.click(await moduleSwitch(TABLES));
      await expectChecked({ [ORDERS]: true, [KITCHEN]: false, [SALON]: true, [TABLES]: false });
      await submitCreate(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("includedModules", ["ORDERS", "SALON"]);
    });

    it("puede crear un plan con solo Pedidos y caja", async () => {
      const { onSubmit, user } = renderCreate();

      await fillCreateForm(user);
      for (const label of DEPENDENT) await user.click(await moduleSwitch(label));
      await submitCreate(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("includedModules", ["ORDERS"]);
    });

    it("puede crear un plan sin ningún módulo (solo carta online) y lo dice", async () => {
      const { onSubmit, user } = renderCreate();

      await fillCreateForm(user);
      expect(screen.queryByText(/Sin ningún módulo, este plan es válido/)).not.toBeInTheDocument();
      await user.click(await moduleSwitch(ORDERS));
      expect(await screen.findByText(/Sin ningún módulo, este plan es válido.*solo tiene la carta online/)).toBeInTheDocument();
      await submitCreate(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("includedModules", []);
    });
  });

  describe("Pedidos y caja y los módulos que lo necesitan", () => {
    it("apagar Pedidos y caja apaga cocina, salón y mesas y los deja deshabilitados", async () => {
      const { user } = renderEdit();

      await user.click(await moduleSwitch(ORDERS));

      await expectChecked({ [ORDERS]: false, [KITCHEN]: false, [SALON]: false, [TABLES]: false });
      for (const label of DEPENDENT) expect(await moduleSwitch(label), label).toBeDisabled();
      expect(await moduleSwitch(ORDERS)).toBeEnabled();
    });

    it("con Pedidos y caja apagado no se puede encender cocina, salón ni mesas", async () => {
      const { user } = renderEdit(makePlan({ includedModules: [] }));

      for (const label of DEPENDENT) {
        const toggle = await moduleSwitch(label);
        expect(toggle, label).toBeDisabled();
        await user.click(toggle);
      }

      await expectChecked({ [ORDERS]: false, [KITCHEN]: false, [SALON]: false, [TABLES]: false });
    });

    it("volver a encender Pedidos y caja habilita los demás sin encenderlos", async () => {
      const { onSubmit, user } = renderEdit();

      await user.click(await moduleSwitch(ORDERS));
      await user.click(await moduleSwitch(ORDERS));

      await expectChecked({ [ORDERS]: true, [KITCHEN]: false, [SALON]: false, [TABLES]: false });
      for (const label of DEPENDENT) expect(await moduleSwitch(label), label).toBeEnabled();
      await user.click(await moduleSwitch(SALON));
      await expectChecked({ [ORDERS]: true, [KITCHEN]: false, [SALON]: true, [TABLES]: false });
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("includedModules", ["ORDERS", "SALON"]);
    });

    it("apagar un módulo que depende de Pedidos y caja no apaga Pedidos y caja", async () => {
      const { user } = renderEdit();

      await user.click(await moduleSwitch(KITCHEN));

      await expectChecked({ [ORDERS]: true, [KITCHEN]: false, [SALON]: true, [TABLES]: true });
    });

    it("al guardar con Pedidos y caja apagado manda la lista vacía, aunque cocina estuviera encendida", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: ["ORDERS", "KITCHEN"] }));

      await user.click(await moduleSwitch(ORDERS));
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      const payload = lastPayload(onSubmit);
      expect(payload).toHaveProperty("includedModules");
      expect(payload.includedModules).toEqual([]);
    });

    // The API refuses KITCHEN, SALON or TABLES without ORDERS. The form never builds that list, but a plan
    // that arrives that way can be seen on screen: it is refused here, with the message, and can be fixed.
    describe("un plan que llega con cocina pero sin Pedidos y caja", () => {
      const inconsistent = () => makePlan({ includedModules: ["KITCHEN"] });

      it("no se guarda: muestra el mensaje en el grupo de módulos, lo enfoca y no llama a onSubmit", async () => {
        const { onSubmit, user } = renderEdit(inconsistent());
        const group = await screen.findByRole("group", { name: "Módulos incluidos" });

        await submitEdit(user);

        expect(await within(group).findByText(MODULES_MESSAGES.ordersRequired)).toBeInTheDocument();
        expect(group).toHaveAccessibleDescription(new RegExp(MODULES_MESSAGES.ordersRequired.slice(0, 30)));
        expect(group).toHaveFocus();
        expect(onSubmit).not.toHaveBeenCalled();
      });

      it("se arregla encendiendo Pedidos y caja", async () => {
        const { onSubmit, user } = renderEdit(inconsistent());

        await submitEdit(user);
        expect(await screen.findByText(MODULES_MESSAGES.ordersRequired)).toBeInTheDocument();
        await user.click(await moduleSwitch(ORDERS));
        await waitFor(() => expect(screen.queryByText(MODULES_MESSAGES.ordersRequired)).not.toBeInTheDocument());
        await submitEdit(user);

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(lastPayload(onSubmit)).toHaveProperty("includedModules", ["ORDERS", "KITCHEN"]);
      });

      it("se arregla apagando cocina: el interruptor sigue habilitado para poder apagarlo", async () => {
        const { onSubmit, user } = renderEdit(inconsistent());

        expect(await moduleSwitch(KITCHEN)).toBeEnabled();
        await user.click(await moduleSwitch(KITCHEN));
        await submitEdit(user);

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(lastPayload(onSubmit).includedModules).toEqual([]);
      });
    });
  });

  describe("cuando el backend rechaza los módulos", () => {
    const BACKEND_MESSAGE = "Included modules must include ORDERS when they include KITCHEN, SALON or TABLES";
    const refusal = (details: Array<Record<string, unknown>>) =>
      new AxiosError("Request failed with status code 400", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 400,
        statusText: "Bad Request",
        headers: {},
        config: {} as never,
        data: { message: "Validation failed", details },
      });
    // The backend's real shape: for a class-validator error `field` is the first word of the message
    // ("Included"), not the property name, and there is no `constraint`.
    const modulesRefusal = () => refusal([{ field: "Included", message: BACKEND_MESSAGE }]);

    it("muestra su mensaje en el grupo de módulos (el campo includedModules), lo enfoca y deja el diálogo abierto", async () => {
      const { onSubmit, onClose, user } = renderEdit();
      onSubmit.mockRejectedValueOnce(modulesRefusal());
      const group = await screen.findByRole("group", { name: "Módulos incluidos" });

      await submitEdit(user);

      expect(await within(group).findByText(BACKEND_MESSAGE)).toBeInTheDocument();
      expect(group).toHaveAccessibleDescription(/Included modules must include ORDERS/);
      expect(group).toHaveFocus();
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("también lo muestra si el backend nombra el campo includedModules", async () => {
      const { onSubmit, user } = renderEdit();
      onSubmit.mockRejectedValueOnce(refusal([{ field: "includedModules", message: BACKEND_MESSAGE }]));
      const group = await screen.findByRole("group", { name: "Módulos incluidos" });

      await submitEdit(user);

      expect(await within(group).findByText(BACKEND_MESSAGE)).toBeInTheDocument();
      expect(group).toHaveAccessibleDescription(/Included modules must include ORDERS/);
    });

    it("el mensaje se va cuando se cambia un módulo", async () => {
      const { onSubmit, user } = renderEdit();
      onSubmit.mockRejectedValueOnce(modulesRefusal());

      await submitEdit(user);
      expect(await screen.findByText(BACKEND_MESSAGE)).toBeInTheDocument();
      await user.click(await moduleSwitch(KITCHEN));

      await waitFor(() => expect(screen.queryByText(BACKEND_MESSAGE)).not.toBeInTheDocument());
    });

    it("un rechazo de otro campo no se muestra en los módulos", async () => {
      const { onSubmit, user } = renderEdit();
      onSubmit.mockRejectedValueOnce(
        refusal([{ field: "maxTables", message: "maxTables must not be less than -1" }])
      );
      const group = await screen.findByRole("group", { name: "Módulos incluidos" });

      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(within(group).queryByText(/maxTables/)).not.toBeInTheDocument();
      expect(group).not.toHaveAccessibleDescription(/maxTables/);
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("también se muestra en el alta", async () => {
      const { onSubmit, user } = renderCreate();
      onSubmit.mockRejectedValueOnce(modulesRefusal());

      await fillCreateForm(user);
      await submitCreate(user);

      expect(await screen.findByText(BACKEND_MESSAGE)).toBeInTheDocument();
    });
  });

  describe("en la edición", () => {
    // `includedModules` replaces the whole list in the backend: an edit only sends it if the group was touched.
    it("se abre con los módulos que trae el plan, y guardar sin tocarlos no manda el campo", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: ["ORDERS", "KITCHEN", "TABLES"] }));

      await expectChecked({ [ORDERS]: true, [KITCHEN]: true, [SALON]: false, [TABLES]: true });
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).not.toHaveProperty("includedModules");
    });

    it("cambiar solo un precio no manda los módulos", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: ["ORDERS", "SALON"] }));
      const monthly = await screen.findByLabelText("Precio mensual (ARS)");

      await user.clear(monthly);
      await user.type(monthly, "49900");
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      const payload = lastPayload(onSubmit);
      expect(payload).toHaveProperty("monthlyPriceArs", 49900);
      expect(payload).not.toHaveProperty("includedModules");
    });

    it("guarda exactamente el conjunto elegido, completo", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: ["ORDERS", "SALON"] }));

      await user.click(await moduleSwitch(KITCHEN));
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("includedModules", ["ORDERS", "KITCHEN", "SALON"]);
    });

    it("los manda en el mismo orden aunque se enciendan al revés", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: [] }));

      await user.click(await moduleSwitch(ORDERS));
      await user.click(await moduleSwitch(TABLES));
      await user.click(await moduleSwitch(KITCHEN));
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("includedModules", ["ORDERS", "KITCHEN", "TABLES"]);
    });

    it("puede guardar el conjunto vacío: un plan sin módulos (solo carta online)", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: ["ORDERS", "KITCHEN", "SALON", "TABLES"] }));

      await user.click(await moduleSwitch(ORDERS));
      await expectChecked({ [ORDERS]: false, [KITCHEN]: false, [SALON]: false, [TABLES]: false });
      expect(screen.getByText(/Sin ningún módulo, este plan es válido/)).toBeInTheDocument();
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      const payload = lastPayload(onSubmit);
      expect(payload).toHaveProperty("includedModules");
      expect(payload.includedModules).toEqual([]);
    });

    it("un plan sin módulos se abre con todo apagado, y guardar sin tocarlos no manda el campo", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: [] }));

      await expectChecked({ [ORDERS]: false, [KITCHEN]: false, [SALON]: false, [TABLES]: false });
      expect(screen.getByText(/Sin ningún módulo, este plan es válido/)).toBeInTheDocument();
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).not.toHaveProperty("includedModules");
    });

    it("tocar un interruptor y dejarlo como estaba no cuenta como cambio", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: ["ORDERS", "KITCHEN", "SALON"] }));

      await user.click(await moduleSwitch(TABLES));
      await user.click(await moduleSwitch(TABLES));
      await expectChecked({ [ORDERS]: true, [KITCHEN]: true, [SALON]: true, [TABLES]: false });
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).not.toHaveProperty("includedModules");
    });

    // A module the backend adds later is not one this screen can show: saving a price must not drop it.
    it("un plan con un módulo que esta pantalla no conoce no lo pierde al editar otro campo", async () => {
      const { onSubmit, user } = renderEdit(
        makePlan({ includedModules: ["ORDERS", "KITCHEN", "FUTURE"] as unknown as Plan["includedModules"] })
      );
      const monthly = await screen.findByLabelText("Precio mensual (ARS)");

      await expectChecked({ [ORDERS]: true, [KITCHEN]: true, [SALON]: false, [TABLES]: false });
      await user.clear(monthly);
      await user.type(monthly, "49900");
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      const payload = lastPayload(onSubmit);
      expect(payload).toHaveProperty("monthlyPriceArs", 49900);
      expect(payload).not.toHaveProperty("includedModules");
    });
  });

  describe("con un backend que no manda la lista", () => {
    it("guardar sin tocar los módulos no manda el campo, para no vaciar la lista del plan", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: undefined }));

      await expectChecked({ [ORDERS]: true, [KITCHEN]: true, [SALON]: true, [TABLES]: true });
      expect(screen.getByText(/El backend no informó los módulos de este plan/)).toBeInTheDocument();
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).not.toHaveProperty("includedModules");
      // The rest of the plan is saved as usual.
      expect(lastPayload(onSubmit)).toMatchObject({ displayName: "Pro", maxMenuItems: 500, active: true });
    });

    it("un `null` se trata igual que un plan sin dato", async () => {
      const { onSubmit, user } = renderEdit(
        makePlan({ includedModules: null as unknown as Plan["includedModules"] })
      );

      expect(await screen.findByText(/El backend no informó los módulos de este plan/)).toBeInTheDocument();
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).not.toHaveProperty("includedModules");
    });

    it("si se toca un módulo, manda la lista completa con ese cambio", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: undefined }));

      await user.click(await moduleSwitch(SALON));
      await expectChecked({ [ORDERS]: true, [KITCHEN]: true, [SALON]: false, [TABLES]: true });
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("includedModules", ["ORDERS", "KITCHEN", "TABLES"]);
    });
  });
});

describe("PlanDialog: solo pedidos manuales", () => {
  const SWITCH = "Solo pedidos manuales";
  const WARNING = /Este plan solo carga pedidos a mano: no suma cocina, salón ni mesas/;
  const manualSwitch = () => screen.findByRole("switch", { name: SWITCH });
  const moduleSwitch = (label: string) => screen.findByRole("switch", { name: label });

  it("es un interruptor entre los módulos y el de delivery, con una ayuda que dice qué deja afuera", async () => {
    renderEdit();

    const toggle = await manualSwitch();
    const group = screen.getByRole("group", { name: "Módulos incluidos" });
    const delivery = screen.getByRole("switch", { name: "Delivery" });
    expect(group.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toggle.compareDocumentPosition(delivery) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toggle).toHaveAccessibleDescription(/El restaurante carga los pedidos a mano/);
    expect(toggle).toHaveAccessibleDescription(/la carta pública es solo para ver/);
    expect(toggle).toHaveAccessibleDescription(/no hay pagos online/);
    expect(toggle).toHaveAccessibleDescription(/stock, proveedores, usuarios del personal, clientes ni estadísticas/);
  });

  describe("en la edición", () => {
    it("se abre apagado en un plan común y guardar sin tocar lo conserva", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ manualOrdersOnly: false }));

      expect(await manualSwitch()).toHaveAttribute("aria-checked", "false");
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("manualOrdersOnly", false);
    });

    it("se abre encendido en un plan que solo carga pedidos a mano y guardar sin tocar lo conserva", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: ["ORDERS"], manualOrdersOnly: true }));

      expect(await manualSwitch()).toHaveAttribute("aria-checked", "true");
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("manualOrdersOnly", true);
    });

    it("un plan de un backend que todavía no trae la marca se abre apagado", async () => {
      const legacy = makePlan();
      delete (legacy as Partial<Plan>).manualOrdersOnly;
      renderEdit(legacy);

      expect(await manualSwitch()).toHaveAttribute("aria-checked", "false");
    });

    it("encenderlo en un plan común se guarda como manualOrdersOnly=true", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: ["ORDERS"] }));

      await user.click(await manualSwitch());
      expect(await manualSwitch()).toHaveAttribute("aria-checked", "true");
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("manualOrdersOnly", true);
    });

    it("apagarlo en un plan que lo tenía encendido manda manualOrdersOnly=false", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ includedModules: ["ORDERS"], manualOrdersOnly: true }));

      await user.click(await manualSwitch());
      expect(await manualSwitch()).toHaveAttribute("aria-checked", "false");
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("manualOrdersOnly", false);
    });

    it("armar el plan BASIC: solo Pedidos y caja y la marca encendida viajan juntos, sin avisos", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ planType: "BASIC", displayName: "Basic" }));

      for (const label of ["Comandas y cocina", "Salón", "Mesas y mozos"]) await user.click(await moduleSwitch(label));
      await user.click(await manualSwitch());
      expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toMatchObject({ includedModules: ["ORDERS"], manualOrdersOnly: true });
    });
  });

  describe("en el alta", () => {
    const fillCreateForm = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByRole("button", { name: "Abrir" }));
      await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
      await user.click(await screen.findByRole("option", { name: "BASIC" }));
      await user.type(screen.getByLabelText("Nombre"), "Basic");
      await user.type(screen.getByLabelText("Descripción"), "Carga pedidos a mano");
    };

    it("un plan nuevo arranca apagado y lo manda en false", async () => {
      const { onSubmit, user } = renderCreate();

      await fillCreateForm(user);
      expect(await manualSwitch()).toHaveAttribute("aria-checked", "false");
      await user.click(screen.getByRole("button", { name: "Crear plan" }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("manualOrdersOnly", false);
    });

    it("encendido, el alta manda manualOrdersOnly=true", async () => {
      const { onSubmit, user } = renderCreate();

      await fillCreateForm(user);
      await user.click(await manualSwitch());
      await user.click(screen.getByRole("button", { name: "Crear plan" }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("manualOrdersOnly", true);
    });
  });

  describe("el aviso de cocina, salón y mesas", () => {
    it("no aparece mientras el interruptor está apagado, aunque el plan tenga los cuatro módulos", async () => {
      renderEdit(makePlan({ manualOrdersOnly: false }));

      await manualSwitch();
      expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    });

    it("aparece al encenderlo con cocina, salón o mesas incluidos, y no impide guardar", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ manualOrdersOnly: false }));

      await user.click(await manualSwitch());

      expect(await screen.findByText(WARNING)).toBeInTheDocument();
      await submitEdit(user);
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toMatchObject({ manualOrdersOnly: true });
    });

    it("aparece con uno solo de los tres módulos, y se va al apagar ese módulo", async () => {
      const { user } = renderEdit(makePlan({ includedModules: ["ORDERS", "SALON"], manualOrdersOnly: true }));

      expect(await screen.findByText(WARNING)).toBeInTheDocument();
      await user.click(await moduleSwitch("Salón"));

      await waitFor(() => expect(screen.queryByText(WARNING)).not.toBeInTheDocument());
    });

    it("no aparece en un plan con solo Pedidos y caja", async () => {
      renderEdit(makePlan({ includedModules: ["ORDERS"], manualOrdersOnly: true }));

      await manualSwitch();
      expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    });

    it("se va al apagar el interruptor", async () => {
      const { user } = renderEdit(makePlan({ manualOrdersOnly: true }));

      expect(await screen.findByText(WARNING)).toBeInTheDocument();
      await user.click(await manualSwitch());

      await waitFor(() => expect(screen.queryByText(WARNING)).not.toBeInTheDocument());
    });
  });
});

describe("PlanDialog: página de precios", () => {
  const supportSelect = () => screen.findByRole("combobox", { name: "Soporte" });
  const whatsappBox = () => screen.findByRole("checkbox", { name: "Canal directo por WhatsApp" });

  /** Elige un nivel en el select de soporte. */
  const chooseSupport = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    await user.click(await supportSelect());
    await user.click(await screen.findByRole("option", { name: label }));
  };

  it("explica el interruptor Recomendado y el interruptor Se vende", async () => {
    renderEdit();

    expect(await screen.findByRole("switch", { name: "Recomendado" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Se marca con «Recomendado» en la página de precios. Hay uno solo: si lo activás acá, se lo saca al plan que lo tenía."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Se vende" })).toBeInTheDocument();
    expect(
      screen.getByText(/Si lo apagás, el plan deja de ofrecerse en la página de precios y al elegir plan/)
    ).toBeInTheDocument();
  });

  it("Recomendado y Se vende se abren con lo que trae el plan", async () => {
    renderEdit(makePlan({ recommended: true, sellable: false }));

    expect(await screen.findByRole("switch", { name: "Recomendado" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "Se vende" })).toHaveAttribute("aria-checked", "false");
  });

  it("marcar Recomendado se guarda como recommended=true", async () => {
    const { onSubmit, user } = renderEdit();

    await user.click(await screen.findByRole("switch", { name: "Recomendado" }));
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("recommended", true);
  });

  it("apagar Se vende manda sellable=false y deja el plan activo", async () => {
    const { onSubmit, user } = renderEdit();

    await user.click(await screen.findByRole("switch", { name: "Se vende" }));
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({ sellable: false, active: true });
  });

  it("lista las funciones del catálogo con sus rótulos y avisa que no activan ni bloquean nada", async () => {
    renderEdit(makePlan({ pricingFeatures: [] }));

    await screen.findByText("Qué incluye (lo que dice la página de precios)");
    const labels = makePricingCatalog().map((feature) => feature.labelEs);
    expect(labels).toHaveLength(9);
    for (const label of labels) {
      expect(await featureBox(label)).not.toBeChecked();
    }
    expect(
      screen.getByText(
        "Es lo que se anuncia: no activa ni bloquea nada. Lo que el plan permite de verdad lo definen los límites y los módulos. La página de precios muestra cada plan como «Todo lo del plan anterior, más:» y las funciones que tildes acá."
      )
    ).toBeInTheDocument();
  });

  it("las casillas siguen el orden del catálogo", async () => {
    platformSettings.getPricingFeaturesService.mockResolvedValue([
      makePricingFeature({ code: "SPLIT", labelEs: "Dividir la cuenta", labelEn: "Split the bill", displayOrder: 0 }),
      makePricingFeature({ code: "QR", labelEs: "Carta con QR", labelEn: "QR menu", displayOrder: 1 }),
    ]);
    renderEdit(makePlan({ pricingFeatures: [] }));

    await featureBox("Carta con QR");
    const group = screen.getByRole("group", { name: "Qué incluye (lo que dice la página de precios)" });
    expect(within(group).getAllByRole("checkbox").map((box) => box.getAttribute("id"))).toEqual([
      "pricing-feature-SPLIT",
      "pricing-feature-QR",
    ]);
  });

  it("junto a cada casilla se ve la línea en inglés, sin ser parte del nombre de la casilla", async () => {
    renderEdit();

    const box = await featureBox("Carta online con QR");
    expect(screen.getByText("Online menu with QR")).toBeInTheDocument();
    expect(box).toHaveAccessibleDescription("Online menu with QR");
    expect(box).toHaveAccessibleName("Carta online con QR");
  });

  it("tilda las funciones que el plan trae", async () => {
    renderEdit(makePlan({ pricingFeatures: ["QR", "SPLIT"] }));

    expect(await featureBox("Carta online con QR")).toBeChecked();
    expect(await featureBox("Cada comensal paga su parte desde la mesa")).toBeChecked();
    expect(await featureBox("Promociones y descuentos")).not.toBeChecked();
  });

  it("una función nueva del catálogo se ve y se puede tildar y guardar con su código", async () => {
    platformSettings.getPricingFeaturesService.mockResolvedValue([
      ...makePricingCatalog(),
      makePricingFeature({
        code: "REPORTES_DE_VENTAS",
        labelEs: "Reportes de ventas",
        labelEn: "Sales reports",
        displayOrder: 9,
      }),
    ]);
    const { onSubmit, user } = renderEdit(makePlan({ pricingFeatures: ["QR"] }));

    await user.click(await featureBox("Reportes de ventas"));
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("pricingFeatures", ["QR", "REPORTES_DE_VENTAS"]);
  });

  it("un rótulo cambiado en el catálogo se ve con el texto nuevo", async () => {
    platformSettings.getPricingFeaturesService.mockResolvedValue([
      makePricingFeature({ code: "QR", labelEs: "Carta digital con QR", labelEn: "Digital QR menu" }),
    ]);
    renderEdit(makePlan({ pricingFeatures: ["QR"] }));

    expect(await featureBox("Carta digital con QR")).toBeChecked();
    expect(screen.queryByRole("checkbox", { name: "Carta online con QR" })).not.toBeInTheDocument();
  });

  it("tildar y destildar funciones cambia la lista que se guarda, en el orden del catálogo", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ pricingFeatures: ["QR", "KITCHEN"] }));

    await user.click(await featureBox("Cada comensal paga su parte desde la mesa"));
    await user.click(await featureBox("Cocina y caja en tiempo real"));
    await user.click(await featureBox("Promociones y descuentos"));
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("pricingFeatures", ["QR", "PROMOTIONS", "SPLIT"]);
  });

  it("destildar todas manda la lista vacía (es válida: la página no lista nada)", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ pricingFeatures: ["QR"] }));

    await user.click(await featureBox("Carta online con QR"));
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("pricingFeatures", []);
  });

  describe("códigos que el catálogo ya no tiene", () => {
    it("un plan que lista una función borrada se abre sin ella y no la manda al guardar", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ pricingFeatures: ["QR", "BORRADA", "SPLIT"] }));

      expect(await featureBox("Carta online con QR")).toBeChecked();
      expect(screen.queryByRole("checkbox", { name: "BORRADA" })).not.toBeInTheDocument();
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("pricingFeatures", ["QR", "SPLIT"]);
    });
  });

  describe("el catálogo todavía no llegó o no se pudo leer", () => {
    it("mientras carga muestra un estado de carga en lugar de las casillas, y el resto del formulario anda", async () => {
      platformSettings.getPricingFeaturesService.mockReturnValue(new Promise(() => {}));
      renderEdit();

      expect(await screen.findByRole("status", { name: "Cargando las funciones" })).toBeInTheDocument();
      expect(screen.queryByRole("checkbox", { name: "Carta online con QR" })).not.toBeInTheDocument();
      expect(screen.getByRole("switch", { name: "Recomendado" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Administrar funciones" })).toBeInTheDocument();
    });

    it("guardar una edición mientras carga NO manda la lista de funciones: el plan conserva la suya", async () => {
      platformSettings.getPricingFeaturesService.mockReturnValue(new Promise(() => {}));
      const { onSubmit, user } = renderEdit(makePlan({ pricingFeatures: ["QR", "KITCHEN"] }));

      await screen.findByRole("status", { name: "Cargando las funciones" });
      await user.click(screen.getByRole("button", { name: "Actualizar plan" }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).not.toHaveProperty("pricingFeatures");
      expect(lastPayload(onSubmit)).toHaveProperty("displayName", "Pro");
    });

    it("si la lectura falla muestra el error con Reintentar y dice qué pasa al guardar", async () => {
      platformSettings.getPricingFeaturesService.mockRejectedValueOnce(new Error("Request failed"));
      renderEdit();

      expect(await screen.findByText("No se pudieron cargar las funciones de la página de precios.")).toBeInTheDocument();
      expect(screen.getByText("Mientras no se pueda leer, el plan se guarda sin cambiar su lista de funciones.")).toBeInTheDocument();
      expect(screen.queryByRole("checkbox", { name: "Carta online con QR" })).not.toBeInTheDocument();
    });

    it("con la lectura caída, guardar una edición no manda la lista de funciones", async () => {
      platformSettings.getPricingFeaturesService.mockRejectedValue(new Error("Request failed"));
      const { onSubmit, user } = renderEdit(makePlan({ pricingFeatures: ["QR"] }));

      await screen.findByText("No se pudieron cargar las funciones de la página de precios.");
      await user.click(screen.getByRole("button", { name: "Actualizar plan" }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).not.toHaveProperty("pricingFeatures");
    });

    it("Reintentar vuelve a leer, aparecen las casillas y la lista del plan se respeta", async () => {
      platformSettings.getPricingFeaturesService.mockRejectedValueOnce(new Error("Request failed"));
      const { onSubmit, user } = renderEdit(makePlan({ pricingFeatures: ["QR", "BORRADA"] }));

      await user.click(await screen.findByRole("button", { name: "Reintentar" }));

      expect(await featureBox("Carta online con QR")).toBeChecked();
      await submitEdit(user);
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("pricingFeatures", ["QR"]);
    });

    it("Reintentar no guarda el plan: es un botón de tipo button", async () => {
      platformSettings.getPricingFeaturesService.mockRejectedValue(new Error("Request failed"));
      const { onSubmit, user } = renderEdit();

      await user.click(await screen.findByRole("button", { name: "Reintentar" }));

      expect(onSubmit).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Reintentar" })).toHaveAttribute("type", "button");
    });

    it("al crear con la lectura caída, el plan se crea sin la lista (el backend le pone todo el catálogo)", async () => {
      platformSettings.getPricingFeaturesService.mockRejectedValue(new Error("Request failed"));
      const { onSubmit, user } = renderCreate();

      await user.click(screen.getByRole("button", { name: "Abrir" }));
      expect(await screen.findByText("Mientras no se pueda leer, el plan se crea con todas las funciones.")).toBeInTheDocument();
      await user.click(await screen.findByRole("combobox", { name: "Tipo de plan" }));
      await user.click(await screen.findByRole("option", { name: "LIGHT" }));
      await user.type(screen.getByLabelText("Nombre"), "Light");
      await user.type(screen.getByLabelText("Descripción"), "Plan light");
      await user.click(screen.getByRole("button", { name: "Crear plan" }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).not.toHaveProperty("pricingFeatures");
    });
  });

  describe("el catálogo vacío", () => {
    it("lo dice y apunta al botón para agregar funciones", async () => {
      platformSettings.getPricingFeaturesService.mockResolvedValue([]);
      const { onSubmit, user } = renderEdit(makePlan({ pricingFeatures: ["QR"] }));

      expect(await screen.findByText(/Todavía no hay funciones en la lista/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Actualizar plan" }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty("pricingFeatures", []);
    });
  });

  it("el select de soporte ofrece Sin soporte y los tres niveles, y dice qué incluye todo soporte", async () => {
    const { user } = renderEdit();

    await user.click(await supportSelect());
    const options = (await screen.findAllByRole("option")).map((option) => option.textContent);
    expect(options).toEqual(["Sin soporte", "Guía paso a paso", "Sesión para cargar la carta", "Sesión y seguimiento"]);
    await user.keyboard("{Escape}");

    expect(
      screen.getByText(
        "Todo plan con soporte incluye el chat 24/7 y el asistente con IA; lo que cambia es el acompañamiento de la puesta en marcha. Sin soporte, el plan no tiene ni el chat."
      )
    ).toBeInTheDocument();
  });

  it("se abre con el soporte del plan y guardar sin tocar lo conserva", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ supportOnboarding: "SESSION_FOLLOW_UP", supportWhatsapp: true }));

    expect(await supportSelect()).toHaveTextContent("Sesión y seguimiento");
    expect(await whatsappBox()).toBeChecked();
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({ supportOnboarding: "SESSION_FOLLOW_UP", supportWhatsapp: true });
  });

  it("cambiar el nivel de soporte se guarda", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ supportOnboarding: "SESSION" }));

    await chooseSupport(user, "Guía paso a paso");
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toHaveProperty("supportOnboarding", "GUIDE");
  });

  it("con soporte se puede tildar el canal directo por WhatsApp y se guarda", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ supportOnboarding: "GUIDE", supportWhatsapp: false }));

    const whatsapp = await whatsappBox();
    expect(whatsapp).toBeEnabled();
    await user.click(whatsapp);
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({ supportOnboarding: "GUIDE", supportWhatsapp: true });
  });

  it("sin soporte, WhatsApp queda deshabilitado y destildado, y se guarda supportOnboarding=null", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ supportOnboarding: "SESSION", supportWhatsapp: true }));
    expect(await whatsappBox()).toBeChecked();

    await chooseSupport(user, "Sin soporte");

    expect(await whatsappBox()).toBeDisabled();
    expect(await whatsappBox()).not.toBeChecked();
    expect(screen.getByText("Necesita que el plan tenga soporte.")).toBeInTheDocument();
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({ supportOnboarding: null, supportWhatsapp: false });
  });

  it("un plan sin soporte se abre con WhatsApp deshabilitado y, al volver a darle soporte, se habilita", async () => {
    const { user } = renderEdit(makePlan({ supportOnboarding: null, supportWhatsapp: false }));

    expect(await supportSelect()).toHaveTextContent("Sin soporte");
    expect(await whatsappBox()).toBeDisabled();

    await chooseSupport(user, "Sesión para cargar la carta");

    expect(await whatsappBox()).toBeEnabled();
  });

  // The two extras the pricing page sells on top of a plan share the field, the validation and the payload rules.
  describe.each([
    {
      field: "deliveryAddonPriceArs",
      label: "Precio de la app de repartidores como extra (ARS por mes)",
      emptyHelp: /Vacío = la app de repartidores no se vende como extra/,
    },
    {
      field: "invoicingAddonPriceArs",
      label: "Precio de la facturación electrónica como extra (ARS por mes)",
      emptyHelp: /Vacío = la facturación electrónica no se vende como extra/,
    },
  ] as const)("el precio del extra $field", ({ field, label, emptyHelp }) => {
    it("es un campo de pesos enteros: vacío = no se vende como extra", async () => {
      renderEdit();

      const addon = await screen.findByLabelText(label);
      expect(addon).toHaveValue("");
      expect(addon).toHaveAttribute("type", "text");
      expect(addon).toHaveAttribute("inputmode", "numeric");
      expect(screen.getByText(emptyHelp)).toBeInTheDocument();
    });

    it("se guarda como entero y dice cómo lo va a guardar", async () => {
      const { onSubmit, user } = renderEdit();
      const addon = await screen.findByLabelText(label);

      await user.type(addon, "12000");
      expect(await screen.findByText("Se guardará como $ 12.000")).toBeInTheDocument();
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty(field, 12000);
    });

    it("vaciarlo manda null para borrarlo", async () => {
      const { onSubmit, user } = renderEdit(makePlan({ [field]: 12000 }));
      const addon = await screen.findByLabelText(label);
      expect(addon).toHaveValue("12000");

      await user.clear(addon);
      await submitEdit(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(lastPayload(onSubmit)).toHaveProperty(field, null);
    });

    it("rechaza un precio con puntos, con 0 o que pasa el tope, y no guarda", async () => {
      const { onSubmit, user } = renderEdit();
      const addon = await screen.findByLabelText(label);

      await user.type(addon, "12.000");
      await submitEdit(user);
      expect(await screen.findByText(ARS_PRICE_MESSAGES.format)).toBeInTheDocument();

      await user.clear(addon);
      await user.type(addon, "0");
      await submitEdit(user);
      expect(await screen.findByText(ARS_PRICE_MESSAGES.min)).toBeInTheDocument();

      await user.clear(addon);
      await user.type(addon, "100000000");
      await submitEdit(user);
      expect(await screen.findByText(ARS_PRICE_MESSAGES.max)).toBeInTheDocument();

      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  it("cada extra se guarda por separado: tocar uno no cambia el otro", async () => {
    const { onSubmit, user } = renderEdit(makePlan({ deliveryAddonPriceArs: 12000, invoicingAddonPriceArs: null }));

    await user.type(await screen.findByLabelText("Precio de la facturación electrónica como extra (ARS por mes)"), "15000");
    await submitEdit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(lastPayload(onSubmit)).toMatchObject({ deliveryAddonPriceArs: 12000, invoicingAddonPriceArs: 15000 });
  });
});

describe("PlanDialog: cada plan carga solo lo que suma al de abajo", () => {
  const free = makePlan({ id: 1, planType: "FREE", displayName: "Gratis", pricingFeatures: ["QR", "KITCHEN"] });
  const light = makePlan({ id: 2, planType: "LIGHT", displayName: "Light", pricingFeatures: ["OPTIONS"] });
  const pro = makePlan({ id: 3, planType: "PRO", displayName: "Pro", pricingFeatures: ["TABLES", "SPLIT"] });
  const enterprise = makePlan({ id: 4, planType: "ENTERPRISE", displayName: "Enterprise", pricingFeatures: [] });

  it("no ofrece las funciones que ya incluyen los planes de abajo y lo avisa", async () => {
    renderEdit(pro, [free, light, pro, enterprise]);

    expect(await featureBox("Salón y mesas con pedidos por mesa")).toBeChecked();
    expect(await featureBox("Cada comensal paga su parte desde la mesa")).toBeChecked();
    expect(await featureBox("Promociones y descuentos")).not.toBeChecked();
    for (const covered of ["Carta online con QR", "Cocina y caja en tiempo real", "Extras y opciones en cada plato"]) {
      expect(screen.queryByRole("checkbox", { name: covered })).toBeNull();
    }
    expect(screen.getByTestId("inherited-features-note")).toHaveTextContent(
      "Se ocultan 3 funciones que ya las incluyen los planes de abajo (Gratis, Light)"
    );
  });

  it("el primer plan ofrece todo el catálogo y no dice nada de lo heredado", async () => {
    renderEdit(free, [free, light, pro]);

    expect(await featureBox("Carta online con QR")).toBeChecked();
    expect(await featureBox("Cada comensal paga su parte desde la mesa")).not.toBeChecked();
    expect(screen.queryByTestId("inherited-features-note")).toBeNull();
  });

  it("guarda solo lo que el plan suma: lo que ya listan los de abajo no se repite, aunque el plan lo tuviera cargado", async () => {
    const { onSubmit, user } = renderEdit(
      makePlan({ ...pro, pricingFeatures: ["QR", "KITCHEN", "OPTIONS", "TABLES"] }),
      [free, light, pro]
    );

    await user.click(await featureBox("Promociones y descuentos"));
    await user.click(screen.getByRole("button", { name: "Actualizar plan" }));

    expect(lastPayload(onSubmit).pricingFeatures).toEqual(["TABLES", "PROMOTIONS"]);
  });

  it("no cuenta como plan de abajo a uno apagado ni a uno que ya no se vende: la página de precios no lo muestra", async () => {
    const hidden = makePlan({ ...light, sellable: false });
    const off = makePlan({ id: 9, planType: "BASIC", displayName: "Basic", active: false, pricingFeatures: ["PAYMENTS"] });
    renderEdit(pro, [free, hidden, off, pro]);

    expect(await featureBox("Extras y opciones en cada plato")).not.toBeChecked();
    expect(await featureBox("Pagos online a tu propia cuenta")).not.toBeChecked();
    expect(screen.getByTestId("inherited-features-note")).toHaveTextContent("(Gratis)");
  });

  it("al crear, lo que se ofrece depende del tipo de plan que se elige", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderWithClient(
      <PlanDialog plans={[free, light]} title="Crear plan" onSubmit={onSubmit} trigger={<button>Abrir</button>} />
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await featureBox("Carta online con QR");

    await user.click(screen.getByLabelText("Tipo de plan"));
    await user.click(await screen.findByRole("option", { name: "PRO" }));

    await waitFor(() => expect(screen.queryByRole("checkbox", { name: "Carta online con QR" })).toBeNull());
    expect(await featureBox("Salón y mesas con pedidos por mesa")).toBeInTheDocument();
  });
});
