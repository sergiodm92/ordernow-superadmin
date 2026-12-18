import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { configure, render as renderUi, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con las tablas y diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

// El detalle de un plan nombra sus funciones con el catálogo de la página de precios, que lee del backend.
const platformSettings = vi.hoisted(() => ({
  getPricingFeaturesService: vi.fn(),
}));
vi.mock("@/modules/admin/services/platformSettingsService", () => platformSettings);

import { PlansTable } from "@/modules/admin/components/plans/PlansTable";
import type { Plan } from "@/modules/admin/types/plan";
import { makePlan, makePricingCatalog, makePricingFeature } from "../../../../helpers/plans";

const render = (ui: ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderUi(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

beforeEach(() => {
  platformSettings.getPricingFeaturesService.mockResolvedValue(makePricingCatalog());
});

const rowOf = (name: string): HTMLElement => {
  const row = screen.getByText(name, { selector: "td" }).closest("tr");
  if (!row) throw new Error(`No hay fila para ${name}`);
  return row;
};

describe("PlansTable: precios", () => {
  it("muestra los precios ARS en es-AR, sin decimales, con el USD de referencia al lado", () => {
    render(<PlansTable plans={[makePlan()]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).getByText("$ 29.900")).toBeInTheDocument();
    expect(within(row).getByText("$ 299.000")).toBeInTheDocument();
    expect(within(row).getByText("USD 9.99 (ref.)")).toBeInTheDocument();
    expect(within(row).getByText("USD 99.90 (ref.)")).toBeInTheDocument();
  });

  it("rotula las columnas de precio como ARS", () => {
    render(<PlansTable plans={[makePlan()]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    expect(screen.getByRole("columnheader", { name: "Precio mensual (ARS)" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Precio anual (ARS)" })).toBeInTheDocument();
  });

  it('muestra "Sin precio" cuando el precio ARS es null, y conserva el USD de referencia', () => {
    render(
      <PlansTable
        plans={[makePlan({ monthlyPriceArs: 15900, yearlyPriceArs: null })]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    const row = rowOf("Pro");
    expect(within(row).getByText("$ 15.900")).toBeInTheDocument();
    expect(within(row).getAllByText("Sin precio")).toHaveLength(1);
    expect(within(row).getByText("USD 99.90 (ref.)")).toBeInTheDocument();
  });

  it('muestra "Sin precio" en los dos ciclos de un plan que todavía no tiene precios', () => {
    render(
      <PlansTable
        plans={[makePlan({ monthlyPriceArs: null, yearlyPriceArs: null })]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(within(rowOf("Pro")).getAllByText("Sin precio")).toHaveLength(2);
  });

  it('un plan de una respuesta sin los campos ARS se ve "Sin precio", no "$ NaN"', () => {
    const legacy = makePlan();
    delete (legacy as Partial<Plan>).monthlyPriceArs;
    delete (legacy as Partial<Plan>).yearlyPriceArs;
    render(<PlansTable plans={[legacy]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).getAllByText("Sin precio")).toHaveLength(2);
    expect(row.textContent).not.toMatch(/NaN|undefined|null/);
  });
});

describe("PlansTable: estado", () => {
  it("muestra Activo, Inactivo y Sin dato según plan.active", () => {
    render(
      <PlansTable
        plans={[
          makePlan({ id: 1, displayName: "Activo plan", active: true }),
          makePlan({ id: 2, displayName: "Inactivo plan", active: false }),
          makePlan({ id: 3, displayName: "Sin dato plan", active: undefined }),
        ]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(within(rowOf("Activo plan")).getByText("Activo")).toBeInTheDocument();
    expect(within(rowOf("Inactivo plan")).getByText("Inactivo")).toBeInTheDocument();
    expect(within(rowOf("Sin dato plan")).getByText("Sin dato")).toBeInTheDocument();
  });

  it('un plan con `active` indefinido no se muestra como "Inactivo"', () => {
    render(
      <PlansTable plans={[makePlan({ active: undefined })]} onEdit={vi.fn()} onDelete={vi.fn()} />
    );

    const row = rowOf("Pro");
    expect(within(row).queryByText("Inactivo")).not.toBeInTheDocument();
    expect(within(row).queryByText("Activo")).not.toBeInTheDocument();
  });

  it("un plan con active=true no se ve como inactivo (el campo ahora viene de la API)", () => {
    render(<PlansTable plans={[makePlan({ active: true })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).getByText("Activo")).toBeInTheDocument();
    expect(within(row).queryByText("Inactivo")).not.toBeInTheDocument();
  });
});

describe("PlansTable: cómo se ofrece el plan", () => {
  it("un plan recomendado muestra la insignia Recomendado, junto a su estado", () => {
    render(<PlansTable plans={[makePlan({ recommended: true })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).getByText("Recomendado")).toBeInTheDocument();
    expect(within(row).getByText("Activo")).toBeInTheDocument();
  });

  it("un plan que no se vende muestra 'No se vende' y sigue Activo: no es lo mismo que Inactivo", () => {
    render(<PlansTable plans={[makePlan({ sellable: false })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).getByText("No se vende")).toBeInTheDocument();
    expect(within(row).getByText("Activo")).toBeInTheDocument();
    expect(within(row).queryByText("Inactivo")).not.toBeInTheDocument();
  });

  it("un plan común (a la venta, sin recomendar) no lleva ninguna de las dos insignias", () => {
    render(<PlansTable plans={[makePlan({ recommended: false, sellable: true })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).queryByText("Recomendado")).not.toBeInTheDocument();
    expect(within(row).queryByText("No se vende")).not.toBeInTheDocument();
  });

  it("muestra el soporte del plan y, si lo tiene, el canal de WhatsApp", () => {
    render(
      <PlansTable
        plans={[
          makePlan({ id: 1, displayName: "Con todo", supportOnboarding: "SESSION_FOLLOW_UP", supportWhatsapp: true }),
          makePlan({ id: 2, displayName: "Sin nada", supportOnboarding: null, supportWhatsapp: false }),
        ]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByRole("columnheader", { name: "Soporte" })).toBeInTheDocument();
    expect(within(rowOf("Con todo")).getByText("Sesión y seguimiento")).toBeInTheDocument();
    expect(within(rowOf("Con todo")).getByText("+ WhatsApp")).toBeInTheDocument();
    expect(within(rowOf("Sin nada")).getByText("Sin soporte")).toBeInTheDocument();
    expect(within(rowOf("Sin nada")).queryByText("+ WhatsApp")).not.toBeInTheDocument();
  });

  it("muestra en la columna Extras el precio de la app de repartidores y el de la facturación, solo los que tiene", () => {
    render(
      <PlansTable
        plans={[
          makePlan({ id: 1, displayName: "Con ambos", deliveryEnabled: false, deliveryAddonPriceArs: 12000, invoicingAddonPriceArs: 15000 }),
          makePlan({ id: 2, displayName: "Solo facturación", deliveryAddonPriceArs: null, invoicingAddonPriceArs: 15000 }),
          makePlan({ id: 3, displayName: "Plan pelado", deliveryAddonPriceArs: null, invoicingAddonPriceArs: null }),
        ]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByRole("columnheader", { name: "Extras" })).toBeInTheDocument();
    expect(within(rowOf("Con ambos")).getByText("App de repartidores: $ 12.000/mes")).toBeInTheDocument();
    expect(within(rowOf("Con ambos")).getByText("Facturación: $ 15.000/mes")).toBeInTheDocument();
    expect(within(rowOf("Solo facturación")).getByText("Facturación: $ 15.000/mes")).toBeInTheDocument();
    expect(within(rowOf("Solo facturación")).queryByText(/App de repartidores:/)).not.toBeInTheDocument();
    expect(within(rowOf("Plan pelado")).getByText("Sin extras")).toBeInTheDocument();
    expect(within(rowOf("Plan pelado")).queryByText(/\/mes/)).not.toBeInTheDocument();
  });

  it("un plan de una respuesta sin los campos nuevos no rompe la tabla", () => {
    const legacy = makePlan();
    for (const key of [
      "recommended",
      "sellable",
      "pricingFeatures",
      "supportOnboarding",
      "supportWhatsapp",
      "deliveryAddonPriceArs",
      "invoicingAddonPriceArs",
    ] as const) {
      delete (legacy as Partial<Plan>)[key];
    }
    render(<PlansTable plans={[legacy]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).getByText("Sin soporte")).toBeInTheDocument();
    expect(row.textContent).not.toMatch(/NaN|undefined|null/);
  });
});

describe("PlansTable: detalle del plan", () => {
  const openDetail = async (plan: Plan) => {
    const user = userEvent.setup();
    render(<PlansTable plans={[plan]} onEdit={vi.fn()} onDelete={vi.fn()} />);
    // Los botones de acción son solo íconos: el primero es "ver detalle".
    await user.click(within(rowOf(plan.displayName)).getAllByRole("button")[0]);
    return within(await screen.findByRole("dialog"));
  };

  it("muestra los precios ARS con su USD de referencia", async () => {
    const dialog = await openDetail(makePlan());

    expect(dialog.getByText("Detalles del plan")).toBeInTheDocument();
    expect(dialog.getByText("Precio mensual (ARS)")).toBeInTheDocument();
    expect(dialog.getByText("$ 29.900")).toBeInTheDocument();
    expect(dialog.getByText("$ 299.000")).toBeInTheDocument();
    expect(dialog.getByText("USD 9.99 (ref.)")).toBeInTheDocument();
  });

  it('muestra "Sin precio" y el estado real del plan', async () => {
    const dialog = await openDetail(
      makePlan({ monthlyPriceArs: null, yearlyPriceArs: 299000, active: false })
    );

    expect(dialog.getByText("Sin precio")).toBeInTheDocument();
    expect(dialog.getByText("$ 299.000")).toBeInTheDocument();
    expect(dialog.getByText("Inactivo")).toBeInTheDocument();
  });

  it("muestra lo que dice la página de precios: recomendado, a la venta, funciones, soporte y extras", async () => {
    const dialog = await openDetail(
      makePlan({
        recommended: true,
        sellable: false,
        pricingFeatures: ["QR", "SPLIT"],
        supportOnboarding: "SESSION",
        supportWhatsapp: true,
        deliveryAddonPriceArs: 12000,
        invoicingAddonPriceArs: 15000,
      })
    );

    expect(dialog.getByText("Página de precios")).toBeInTheDocument();
    expect(await dialog.findByText("Carta online con QR")).toBeInTheDocument();
    expect(dialog.getByText("Cada comensal paga su parte desde la mesa")).toBeInTheDocument();
    expect(dialog.queryByText("Promociones y descuentos")).not.toBeInTheDocument();
    expect(dialog.getByText("Sesión para cargar la carta + canal directo por WhatsApp")).toBeInTheDocument();
    expect(dialog.getByText("App de repartidores como extra")).toBeInTheDocument();
    expect(dialog.getByText("$ 12.000 por mes")).toBeInTheDocument();
    expect(dialog.getByText("Facturación electrónica como extra")).toBeInTheDocument();
    expect(dialog.getByText("$ 15.000 por mes")).toBeInTheDocument();
    expect(dialog.getByText("No se vende")).toBeInTheDocument();
  });

  it("las funciones se nombran con el catálogo: un rótulo cambiado y una función nueva se leen con su texto", async () => {
    platformSettings.getPricingFeaturesService.mockResolvedValue([
      makePricingFeature({ code: "QR", labelEs: "Carta digital con QR", labelEn: "Digital QR menu" }),
      makePricingFeature({ code: "REPORTES_DE_VENTAS", labelEs: "Reportes de ventas", labelEn: "Sales reports", displayOrder: 1 }),
    ]);
    const dialog = await openDetail(makePlan({ pricingFeatures: ["QR", "REPORTES_DE_VENTAS"] }));

    expect(await dialog.findByText("Carta digital con QR")).toBeInTheDocument();
    expect(dialog.getByText("Reportes de ventas")).toBeInTheDocument();
    expect(dialog.queryByText("Carta online con QR")).not.toBeInTheDocument();
  });

  it("un código que el catálogo no tiene se muestra como el código", async () => {
    const dialog = await openDetail(makePlan({ pricingFeatures: ["QR", "BORRADA"] }));

    expect(await dialog.findByText("Carta online con QR")).toBeInTheDocument();
    expect(dialog.getByText("BORRADA")).toBeInTheDocument();
  });

  it("mientras el catálogo carga no muestra los códigos pelados: muestra un estado de carga", async () => {
    platformSettings.getPricingFeaturesService.mockReturnValue(new Promise(() => {}));
    const dialog = await openDetail(makePlan({ pricingFeatures: ["QR", "KITCHEN"] }));

    expect(dialog.getByRole("status", { name: "Cargando las funciones" })).toBeInTheDocument();
    expect(dialog.queryByText("QR")).not.toBeInTheDocument();
  });

  it("si el catálogo no se pudo leer, las funciones del plan se ven por su código", async () => {
    platformSettings.getPricingFeaturesService.mockRejectedValue(new Error("Request failed"));
    const dialog = await openDetail(makePlan({ pricingFeatures: ["QR", "KITCHEN"] }));

    expect(await dialog.findByText("QR")).toBeInTheDocument();
    expect(dialog.getByText("KITCHEN")).toBeInTheDocument();
  });

  it("un plan sin funciones, sin soporte y sin extras lo dice con palabras", async () => {
    const dialog = await openDetail(
      makePlan({
        pricingFeatures: [],
        supportOnboarding: null,
        supportWhatsapp: false,
        deliveryAddonPriceArs: null,
        invoicingAddonPriceArs: null,
      })
    );

    expect(dialog.getByText("La página de precios no lista ninguna función.")).toBeInTheDocument();
    expect(dialog.getByText("Sin soporte")).toBeInTheDocument();
    // One line per extra: the courier app and the electronic invoicing.
    expect(dialog.getAllByText("No se vende como extra")).toHaveLength(2);
  });

  it("un extra a la vez: el que no tiene precio dice que no se vende como extra", async () => {
    const dialog = await openDetail(makePlan({ deliveryAddonPriceArs: null, invoicingAddonPriceArs: 15000 }));

    expect(dialog.getByText("$ 15.000 por mes")).toBeInTheDocument();
    expect(dialog.getAllByText("No se vende como extra")).toHaveLength(1);
  });

  it('muestra "Sin dato" si el plan no trae `active`', async () => {
    const dialog = await openDetail(makePlan({ active: undefined }));

    expect(dialog.getByText("Sin dato")).toBeInTheDocument();
    expect(dialog.queryByText("Inactivo")).not.toBeInTheDocument();
  });
});

describe("PlansTable: acciones que siguen funcionando", () => {
  it("editar llama a onEdit con el plan", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const plan = makePlan();
    render(<PlansTable plans={[plan]} onEdit={onEdit} onDelete={vi.fn()} />);

    await user.click(within(rowOf("Pro")).getAllByRole("button")[1]);

    expect(onEdit).toHaveBeenCalledWith(plan);
  });

  // La tabla solo avisa que se pidió eliminar: la confirmación (ConfirmDialog) es de la página.
  it("eliminar llama a onDelete con el id", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    render(<PlansTable plans={[makePlan({ id: 42 })]} onEdit={vi.fn()} onDelete={onDelete} />);

    await user.click(within(rowOf("Pro")).getAllByRole("button")[2]);

    expect(onDelete).toHaveBeenCalledWith(42);
  });

  it("la búsqueda filtra por nombre, descripción y tipo", async () => {
    const user = userEvent.setup();
    render(
      <PlansTable
        plans={[
          makePlan({ id: 1, displayName: "Basico", planType: "BASIC", description: "Para empezar" }),
          makePlan({ id: 2, displayName: "Profesional", planType: "PRO", description: "Para crecer" }),
        ]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    await user.type(screen.getByPlaceholderText("Buscar planes..."), "crecer");

    expect(screen.getByText("Profesional", { selector: "td" })).toBeInTheDocument();
    expect(screen.queryByText("Basico", { selector: "td" })).not.toBeInTheDocument();
  });
});

describe("PlansTable: aspecto compartido", () => {
  it("las acciones son botones de ícono con nombre accesible", () => {
    render(<PlansTable plans={[makePlan()]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Ver el detalle de Pro" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar Pro" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar Pro" })).toBeInTheDocument();
  });

  it("el estado y el delivery son pastillas de estado, sin el verde fijo de antes", () => {
    render(<PlansTable plans={[makePlan({ active: true, deliveryEnabled: true })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).getByText("Activo")).toHaveAttribute("data-tone", "success");
    expect(within(row).getByText("Sí")).toHaveAttribute("data-tone", "success");
    expect(row.innerHTML).not.toMatch(/bg-green-600/);
  });

  it("los textos de la tabla están en español", () => {
    render(<PlansTable plans={[makePlan()]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    expect(within(rowOf("Pro")).getByText("Ítems: 500")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Acciones" })).toBeInTheDocument();
  });

  it("sin planes muestra un estado vacío, y sin coincidencias de búsqueda otro", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<PlansTable plans={[]} onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("Todavía no hay planes creados.")).toBeInTheDocument();

    rerender(<PlansTable plans={[makePlan()]} onEdit={vi.fn()} onDelete={vi.fn()} />);
    await user.type(screen.getByPlaceholderText("Buscar planes..."), "zzz");
    expect(screen.getByText("Ningún plan coincide con la búsqueda.")).toBeInTheDocument();
  });

  it("mientras carga, la tabla queda ocupada", () => {
    render(<PlansTable plans={[]} isLoading onEdit={vi.fn()} onDelete={vi.fn()} />);

    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  });
});

describe("PlansTable: límite de cartas", () => {
  it("muestra las cartas junto a los demás límites del plan", () => {
    render(<PlansTable plans={[makePlan({ maxMenus: 3 })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).getByText("Ítems: 500")).toBeInTheDocument();
    expect(within(row).getByText("Cartas: 3")).toBeInTheDocument();
  });

  it('-1 se ve "Ilimitado", como en los demás límites, y 0 se ve 0', () => {
    render(
      <PlansTable
        plans={[
          makePlan({ id: 1, displayName: "Sin tope", maxMenus: -1 }),
          makePlan({ id: 2, displayName: "Sin cartas", maxMenus: 0 }),
          makePlan({ id: 3, displayName: "Gratis", planType: "FREE", maxMenus: 1 }),
        ]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(within(rowOf("Sin tope")).getByText("Cartas: Ilimitado")).toBeInTheDocument();
    expect(within(rowOf("Sin cartas")).getByText("Cartas: 0")).toBeInTheDocument();
    expect(within(rowOf("Gratis")).getByText("Cartas: 1")).toBeInTheDocument();
  });

  it("el detalle del plan lista las cartas entre sus límites", async () => {
    const user = userEvent.setup();
    render(<PlansTable plans={[makePlan({ maxMenus: -1 })]} onEdit={vi.fn()} onDelete={vi.fn()} />);
    await user.click(within(rowOf("Pro")).getAllByRole("button")[0]);
    const dialog = within(await screen.findByRole("dialog"));

    const row = within(dialog.getByText("Cartas").closest("div") as HTMLElement);
    expect(row.getByText("Ilimitado")).toBeInTheDocument();
  });
});

describe("PlansTable: módulos", () => {
  it("tiene la columna Módulos", () => {
    render(<PlansTable plans={[makePlan()]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    expect(screen.getByRole("columnheader", { name: "Módulos" })).toBeInTheDocument();
  });

  it('un plan con los cuatro módulos dice "4 de 4 módulos" y los nombra al pasar el mouse', () => {
    render(<PlansTable plans={[makePlan({ includedModules: ["ORDERS", "KITCHEN", "SALON", "TABLES"] })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const pill = within(rowOf("Pro")).getByText("4 de 4 módulos");
    expect(pill).toHaveAttribute("data-tone", "success");
    expect(pill.parentElement).toHaveAttribute("title", "Pedidos y caja, Comandas y cocina, Salón, Mesas y mozos");
  });

  it("un plan con algunos módulos dice cuántos y cuáles son", () => {
    render(<PlansTable plans={[makePlan({ includedModules: ["TABLES", "ORDERS", "KITCHEN"] })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const pill = within(rowOf("Pro")).getByText("3 de 4 módulos");
    expect(pill).toHaveAttribute("data-tone", "info");
    expect(pill.parentElement).toHaveAttribute("title", "Pedidos y caja, Comandas y cocina, Mesas y mozos");
  });

  it('un plan con solo Pedidos y caja dice "1 de 4 módulos"', () => {
    render(<PlansTable plans={[makePlan({ includedModules: ["ORDERS"] })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const pill = within(rowOf("Pro")).getByText("1 de 4 módulos");
    expect(pill.parentElement).toHaveAttribute("title", "Pedidos y caja");
  });

  it('un plan sin módulos dice "Solo carta online" y lo explica al pasar el mouse', () => {
    render(<PlansTable plans={[makePlan({ includedModules: [] })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    const pill = within(row).getByText("Solo carta online");
    expect(pill).toHaveAttribute("data-tone", "neutral");
    expect(pill.parentElement).toHaveAttribute("title", expect.stringMatching(/solo tiene la carta online/));
    expect(within(row).queryByText(/de 4 módulos/)).not.toBeInTheDocument();
  });

  it('un plan de una respuesta sin la lista dice "Sin dato": no se ve como un plan sin módulos', () => {
    render(<PlansTable plans={[makePlan({ includedModules: undefined })]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Pro");
    expect(within(row).getByText("Sin dato")).toBeInTheDocument();
    expect(within(row).queryByText("Solo carta online")).not.toBeInTheDocument();
    expect(row.textContent).not.toMatch(/NaN|undefined|null/);
  });

  it("cada plan muestra sus propios módulos", () => {
    render(
      <PlansTable
        plans={[
          makePlan({ id: 1, displayName: "Gratis", planType: "FREE", includedModules: [] }),
          makePlan({ id: 2, displayName: "Light", planType: "LIGHT", includedModules: ["ORDERS"] }),
          makePlan({ id: 3, displayName: "Basico", planType: "BASIC", includedModules: ["ORDERS", "KITCHEN"] }),
          makePlan({ id: 4, displayName: "Completo", planType: "PRO", includedModules: ["ORDERS", "KITCHEN", "SALON", "TABLES"] }),
        ]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(within(rowOf("Gratis")).getByText("Solo carta online")).toBeInTheDocument();
    expect(within(rowOf("Light")).getByText("1 de 4 módulos")).toBeInTheDocument();
    expect(within(rowOf("Basico")).getByText("2 de 4 módulos")).toBeInTheDocument();
    expect(within(rowOf("Completo")).getByText("4 de 4 módulos")).toBeInTheDocument();
  });
});

describe("PlansTable: módulos en el detalle", () => {
  const openDetail = async (plan: Plan) => {
    const user = userEvent.setup();
    render(<PlansTable plans={[plan]} onEdit={vi.fn()} onDelete={vi.fn()} />);
    await user.click(within(rowOf(plan.displayName)).getAllByRole("button")[0]);
    return within(await screen.findByRole("dialog"));
  };

  /** The row of a module in the detail: its label and whether the plan includes it. */
  const moduleRow = (dialog: ReturnType<typeof within>, label: string) =>
    within(dialog.getByText(label).closest("div") as HTMLElement);

  it("lista los cuatro módulos con su nombre y si el plan los incluye", async () => {
    const dialog = await openDetail(makePlan({ includedModules: ["ORDERS", "SALON"] }));

    expect(dialog.getByText("Módulos incluidos")).toBeInTheDocument();
    expect(moduleRow(dialog, "Pedidos y caja").getByText("Incluido")).toHaveAttribute("data-tone", "success");
    expect(moduleRow(dialog, "Comandas y cocina").getByText("No incluido")).toHaveAttribute("data-tone", "neutral");
    expect(moduleRow(dialog, "Salón").getByText("Incluido")).toHaveAttribute("data-tone", "success");
    expect(moduleRow(dialog, "Mesas y mozos").getByText("No incluido")).toBeInTheDocument();
  });

  it("un plan con los cuatro módulos los muestra todos como incluidos", async () => {
    const dialog = await openDetail(makePlan({ includedModules: ["ORDERS", "KITCHEN", "SALON", "TABLES"] }));

    expect(dialog.getAllByText("Incluido")).toHaveLength(4);
    expect(dialog.queryByText("No incluido")).not.toBeInTheDocument();
    expect(dialog.queryByText(/Sin ningún módulo/)).not.toBeInTheDocument();
  });

  it("un plan sin módulos muestra los cuatro como no incluidos y dice que es solo carta online", async () => {
    const dialog = await openDetail(makePlan({ includedModules: [] }));

    expect(dialog.getAllByText("No incluido")).toHaveLength(4);
    expect(dialog.queryByText("Incluido")).not.toBeInTheDocument();
    expect(dialog.getByText(/Sin ningún módulo, este plan es válido.*solo tiene la carta online/)).toBeInTheDocument();
  });

  it('un plan sin la lista dice "Sin dato" en vez de marcar todo como no incluido', async () => {
    const dialog = await openDetail(makePlan({ includedModules: undefined }));

    expect(dialog.getByText("Módulos incluidos")).toBeInTheDocument();
    expect(dialog.getByText("Sin dato")).toBeInTheDocument();
    expect(dialog.queryByText("No incluido")).not.toBeInTheDocument();
    expect(dialog.queryByText("Comandas y cocina")).not.toBeInTheDocument();
  });
});

describe("PlansTable: solo pedidos manuales", () => {
  const manualBasic = () =>
    makePlan({ id: 2, displayName: "Basico", planType: "BASIC", includedModules: ["ORDERS"], manualOrdersOnly: true });

  it('un plan que solo carga pedidos a mano lleva la etiqueta "Solo pedidos manuales" junto a sus módulos', () => {
    render(<PlansTable plans={[manualBasic()]} onEdit={vi.fn()} onDelete={vi.fn()} />);

    const row = rowOf("Basico");
    expect(within(row).getByText("1 de 4 módulos")).toBeInTheDocument();
    const label = within(row).getByText("Solo pedidos manuales");
    expect(label).toHaveAttribute("data-tone", "info");
    expect(label.parentElement).toHaveAttribute("title", expect.stringMatching(/carga los pedidos a mano.*pagos online/));
  });

  it("un plan común, y uno de una respuesta que no trae la marca, no llevan la etiqueta", () => {
    const legacy = makePlan({ id: 3, displayName: "Antiguo" });
    delete (legacy as Partial<Plan>).manualOrdersOnly;
    render(
      <PlansTable
        plans={[makePlan({ id: 1, displayName: "Comun", manualOrdersOnly: false }), legacy]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(within(rowOf("Comun")).queryByText("Solo pedidos manuales")).not.toBeInTheDocument();
    expect(within(rowOf("Antiguo")).queryByText("Solo pedidos manuales")).not.toBeInTheDocument();
    expect(rowOf("Antiguo").textContent).not.toMatch(/NaN|undefined|null/);
  });

  const openDetail = async (plan: Plan) => {
    const user = userEvent.setup();
    render(<PlansTable plans={[plan]} onEdit={vi.fn()} onDelete={vi.fn()} />);
    await user.click(within(rowOf(plan.displayName)).getAllByRole("button")[0]);
    return within(await screen.findByRole("dialog"));
  };

  it("el detalle del plan explica qué deja afuera", async () => {
    const dialog = await openDetail(manualBasic());

    expect(dialog.getByRole("heading", { name: "Solo pedidos manuales" })).toBeInTheDocument();
    expect(dialog.getByText(/la carta pública es solo para ver/)).toBeInTheDocument();
    expect(dialog.getByText(/stock, proveedores, usuarios del personal, clientes ni estadísticas/)).toBeInTheDocument();
  });

  it("el detalle de un plan común no dice nada de pedidos manuales", async () => {
    const dialog = await openDetail(makePlan({ manualOrdersOnly: false }));

    expect(dialog.getByText("Módulos incluidos")).toBeInTheDocument();
    expect(dialog.queryByRole("heading", { name: "Solo pedidos manuales" })).not.toBeInTheDocument();
    expect(dialog.queryByText(/la carta pública es solo para ver/)).not.toBeInTheDocument();
  });
});
