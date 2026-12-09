import { describe, expect, it } from "vitest";
import {
  PLAN_MODULES,
  PLAN_MODULE_INFO,
  PLAN_MODULES_NOT_INCLUDED_NOTE,
  getPlanModuleLabels,
  normalizePlanModules,
  toCanonicalPlanModules,
} from "@/modules/admin/utils/planModules";

describe("PLAN_MODULES", () => {
  it("lists the three modules in the order they are shown", () => {
    expect([...PLAN_MODULES]).toEqual(["KITCHEN", "SALON", "TABLES"]);
  });

  it("gives every module a label and a hint in Spanish", () => {
    expect(PLAN_MODULE_INFO).toEqual({
      KITCHEN: { label: "Comandas y cocina", hint: "KDS, comandas y áreas de producción" },
      SALON: { label: "Salón", hint: "Plano del salón y seguimiento de ocupación" },
      TABLES: { label: "Mesas y mozos", hint: "Mesas, mozos, QR de mesa y pedidos desde la mesa" },
    });
    expect(Object.keys(PLAN_MODULE_INFO)).toEqual([...PLAN_MODULES]);
  });

  it("says what a module left out means for the restaurant", () => {
    expect(PLAN_MODULES_NOT_INCLUDED_NOTE).toMatch(/se oculta en el panel del restaurante y no genera datos/);
  });
});

describe("toCanonicalPlanModules", () => {
  it("puts the modules in the order of PLAN_MODULES, without repeats or unknown values", () => {
    expect(toCanonicalPlanModules(["TABLES", "KITCHEN", "TABLES", "FUTURE"])).toEqual(["KITCHEN", "TABLES"]);
  });

  it("keeps an empty list empty and returns a new list", () => {
    const modules: string[] = [];
    expect(toCanonicalPlanModules(modules)).toEqual([]);
    expect(toCanonicalPlanModules(modules)).not.toBe(modules);
  });
});

describe("normalizePlanModules", () => {
  it("keeps a valid list and puts it in the order of PLAN_MODULES", () => {
    expect(normalizePlanModules(["KITCHEN", "SALON", "TABLES"])).toEqual(["KITCHEN", "SALON", "TABLES"]);
    expect(normalizePlanModules(["TABLES", "KITCHEN"])).toEqual(["KITCHEN", "TABLES"]);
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
    expect(getPlanModuleLabels(["TABLES", "KITCHEN"])).toEqual(["Comandas y cocina", "Mesas y mozos"]);
  });

  it("is empty for a plan with no modules or without the list", () => {
    expect(getPlanModuleLabels([])).toEqual([]);
    expect(getPlanModuleLabels(undefined)).toEqual([]);
  });
});
