import { describe, expect, it } from "vitest";
import {
  ORDERS_DEPENDENT_MODULES,
  PLAN_MANUAL_ORDERS_ONLY_HINT,
  PLAN_MANUAL_ORDERS_ONLY_LABEL,
  PLAN_MANUAL_ORDERS_ONLY_MODULES_WARNING,
  PLAN_MODULES,
  PLAN_MODULE_INFO,
  PLAN_MODULES_NOT_INCLUDED_NOTE,
  PLAN_NO_MODULES_NOTE,
  getPlanModuleLabels,
  hasOrdersDependentModules,
  isMissingOrdersModule,
  normalizePlanModules,
  setPlanModule,
  toCanonicalPlanModules,
} from "@/modules/admin/utils/planModules";

describe("PLAN_MODULES", () => {
  it("lists the four modules in the order they are shown, ORDERS first", () => {
    expect([...PLAN_MODULES]).toEqual(["ORDERS", "KITCHEN", "SALON", "TABLES"]);
  });

  it("gives every module a label and a hint in Spanish", () => {
    expect(PLAN_MODULE_INFO).toEqual({
      ORDERS: {
        label: "Pedidos y caja",
        hint: "Tomar, cobrar y seguir pedidos, y la caja. Comandas y cocina, Salón y Mesas y mozos lo necesitan",
      },
      KITCHEN: { label: "Comandas y cocina", hint: "KDS, comandas y áreas de producción. Requiere Pedidos y caja" },
      SALON: { label: "Salón", hint: "Plano del salón y seguimiento de ocupación. Requiere Pedidos y caja" },
      TABLES: {
        label: "Mesas y mozos",
        hint: "Mesas, mozos, QR de mesa y pedidos desde la mesa. Requiere Pedidos y caja",
      },
    });
    expect(Object.keys(PLAN_MODULE_INFO)).toEqual([...PLAN_MODULES]);
  });

  it("says what a module left out means for the restaurant, and that no module at all is online menu only", () => {
    expect(PLAN_MODULES_NOT_INCLUDED_NOTE).toMatch(/se oculta en el panel del restaurante y no genera datos/);
    expect(PLAN_MODULES_NOT_INCLUDED_NOTE).toMatch(/solo la carta online/);
    expect(PLAN_NO_MODULES_NOTE).toMatch(/es válido.*solo tiene la carta online/);
  });

  it("marks KITCHEN, SALON and TABLES as the modules that need ORDERS", () => {
    expect([...ORDERS_DEPENDENT_MODULES]).toEqual(["KITCHEN", "SALON", "TABLES"]);
  });
});

describe("toCanonicalPlanModules", () => {
  it("puts the modules in the order of PLAN_MODULES, without repeats or unknown values", () => {
    expect(toCanonicalPlanModules(["TABLES", "KITCHEN", "TABLES", "FUTURE", "ORDERS"])).toEqual([
      "ORDERS",
      "KITCHEN",
      "TABLES",
    ]);
  });

  it("keeps an empty list empty and returns a new list", () => {
    const modules: string[] = [];
    expect(toCanonicalPlanModules(modules)).toEqual([]);
    expect(toCanonicalPlanModules(modules)).not.toBe(modules);
  });
});

describe("normalizePlanModules", () => {
  it("keeps a valid list and puts it in the order of PLAN_MODULES", () => {
    expect(normalizePlanModules(["ORDERS", "KITCHEN", "SALON", "TABLES"])).toEqual([
      "ORDERS",
      "KITCHEN",
      "SALON",
      "TABLES",
    ]);
    expect(normalizePlanModules(["TABLES", "KITCHEN", "ORDERS"])).toEqual(["ORDERS", "KITCHEN", "TABLES"]);
  });

  it("keeps an empty list empty: a plan with no modules is not a plan without data", () => {
    expect(normalizePlanModules([])).toEqual([]);
  });

  it("drops repeats and modules it does not know", () => {
    expect(normalizePlanModules(["SALON", "SALON", "FUTURE"])).toEqual(["SALON"]);
  });

  it("returns undefined when the list is missing", () => {
    expect(normalizePlanModules(undefined)).toBeUndefined();
    expect(normalizePlanModules(null)).toBeUndefined();
  });

  it("returns a new list each time", () => {
    const modules = ["KITCHEN"];
    expect(normalizePlanModules(modules)).not.toBe(modules);
  });
});

describe("getPlanModuleLabels", () => {
  it("names the modules in order", () => {
    expect(getPlanModuleLabels(["TABLES", "KITCHEN", "ORDERS"])).toEqual([
      "Pedidos y caja",
      "Comandas y cocina",
      "Mesas y mozos",
    ]);
  });

  it("is empty for a plan with no modules or without the list", () => {
    expect(getPlanModuleLabels([])).toEqual([]);
    expect(getPlanModuleLabels(undefined)).toEqual([]);
  });
});

describe("isMissingOrdersModule", () => {
  it.each([
    [["KITCHEN"]],
    [["SALON"]],
    [["TABLES"]],
    [["SALON", "TABLES"]],
    [["KITCHEN", "SALON", "TABLES"]],
  ])("is true for %j (no ORDERS)", (modules) => {
    expect(isMissingOrdersModule(modules)).toBe(true);
  });

  it.each([
    [[]],
    [["ORDERS"]],
    [["ORDERS", "KITCHEN"]],
    [["ORDERS", "KITCHEN", "SALON", "TABLES"]],
  ])("is false for %j", (modules) => {
    expect(isMissingOrdersModule(modules)).toBe(false);
  });

  it("ignores values it does not know", () => {
    expect(isMissingOrdersModule(["FUTURE"])).toBe(false);
  });
});

describe("hasOrdersDependentModules", () => {
  it.each([[["KITCHEN"]], [["SALON"]], [["TABLES"]], [["ORDERS", "KITCHEN"]], [["ORDERS", "KITCHEN", "SALON", "TABLES"]]])(
    "is true for %j",
    (modules) => {
      expect(hasOrdersDependentModules(modules)).toBe(true);
    }
  );

  it.each([[[]], [["ORDERS"]], [["FUTURE"]]])("is false for %j: nothing beyond Pedidos y caja", (modules) => {
    expect(hasOrdersDependentModules(modules)).toBe(false);
  });
});

describe("the manual-orders-only texts", () => {
  it("names the flag and says what it leaves out, in Spanish", () => {
    expect(PLAN_MANUAL_ORDERS_ONLY_LABEL).toBe("Solo pedidos manuales");
    expect(PLAN_MANUAL_ORDERS_ONLY_HINT).toMatch(/carga los pedidos a mano/);
    expect(PLAN_MANUAL_ORDERS_ONLY_HINT).toMatch(/pagos online/);
    expect(PLAN_MANUAL_ORDERS_ONLY_HINT).toMatch(/stock, proveedores, usuarios del personal, clientes ni estadísticas/);
  });

  it("warns that the plan adds no kitchen, salon or tables", () => {
    expect(PLAN_MANUAL_ORDERS_ONLY_MODULES_WARNING).toContain("Este plan solo carga pedidos a mano: no suma cocina, salón ni mesas");
  });
});

describe("setPlanModule", () => {
  it("turning ORDERS off also turns KITCHEN, SALON and TABLES off", () => {
    expect(setPlanModule(["ORDERS", "KITCHEN", "SALON", "TABLES"], "ORDERS", false)).toEqual([]);
    expect(setPlanModule(["ORDERS", "SALON"], "ORDERS", false)).toEqual([]);
  });

  it("turning one dependent module on also turns ORDERS on", () => {
    expect(setPlanModule([], "KITCHEN", true)).toEqual(["ORDERS", "KITCHEN"]);
    expect(setPlanModule([], "TABLES", true)).toEqual(["ORDERS", "TABLES"]);
  });

  it("turning ORDERS on does not turn the others on", () => {
    expect(setPlanModule([], "ORDERS", true)).toEqual(["ORDERS"]);
  });

  it("turning a dependent module off or on leaves the rest alone, in order", () => {
    expect(setPlanModule(["ORDERS", "KITCHEN", "SALON"], "KITCHEN", false)).toEqual(["ORDERS", "SALON"]);
    expect(setPlanModule(["ORDERS", "TABLES"], "KITCHEN", true)).toEqual(["ORDERS", "KITCHEN", "TABLES"]);
  });

  it("turning on a module that is already on changes nothing", () => {
    expect(setPlanModule(["ORDERS", "SALON"], "SALON", true)).toEqual(["ORDERS", "SALON"]);
  });

  it("never returns an invalid list and does not change the one it receives", () => {
    const original = ["ORDERS", "KITCHEN"];
    for (const module of PLAN_MODULES) {
      for (const on of [true, false]) {
        const next = setPlanModule(original, module, on);
        expect(isMissingOrdersModule(next), `${module} ${on}`).toBe(false);
        expect(next).not.toBe(original);
      }
    }
    expect(original).toEqual(["ORDERS", "KITCHEN"]);
  });
});
