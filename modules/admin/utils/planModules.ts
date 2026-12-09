/**
 * The modules a plan can include, in the order they are listed everywhere (dialog, table, detail).
 * They are the values of `includedModules` in the plan DTOs.
 */
export const PLAN_MODULES = ["KITCHEN", "SALON", "TABLES"] as const;

export type PlanModule = (typeof PLAN_MODULES)[number];

/** What the super admin reads for each module: a short name and what the module covers. */
export const PLAN_MODULE_INFO: Record<PlanModule, { label: string; hint: string }> = {
  KITCHEN: { label: "Comandas y cocina", hint: "KDS, comandas y áreas de producción" },
  SALON: { label: "Salón", hint: "Plano del salón y seguimiento de ocupación" },
  TABLES: { label: "Mesas y mozos", hint: "Mesas, mozos, QR de mesa y pedidos desde la mesa" },
};

/** What leaving a module out of a plan means for the restaurants on it. */
export const PLAN_MODULES_NOT_INCLUDED_NOTE =
  "Lo que no esté incluido se oculta en el panel del restaurante y no genera datos (comandas, mesas...).";

/** The modules of a list in `PLAN_MODULES` order, without repeats or values this app does not know. */
export function toCanonicalPlanModules(modules: readonly string[]): PlanModule[] {
  return PLAN_MODULES.filter((module) => modules.includes(module));
}

/**
 * The modules of a list as the plan DTOs carry them, in canonical order (see `toCanonicalPlanModules`).
 * `undefined` (or `null`) stays `undefined`: the plan did not say. An empty list stays empty.
 */
export function normalizePlanModules(
  modules: readonly string[] | null | undefined
): PlanModule[] | undefined {
  return Array.isArray(modules) ? toCanonicalPlanModules(modules) : undefined;
}

/** The labels of the modules in a list, in `PLAN_MODULES` order. */
export function getPlanModuleLabels(modules: readonly string[] | null | undefined): string[] {
  return (normalizePlanModules(modules) ?? []).map((module) => PLAN_MODULE_INFO[module].label);
}
