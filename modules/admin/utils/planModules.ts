/**
 * The modules a plan can include, in the order they are listed everywhere (dialog, table, detail).
 * They are the values of `includedModules` in the plan DTOs. ORDERS (taking, paying and following
 * orders, and the cash register) comes first because the other three cannot exist without it.
 */
export const PLAN_MODULES = ["ORDERS", "KITCHEN", "SALON", "TABLES"] as const;

export type PlanModule = (typeof PLAN_MODULES)[number];

/** The modules that need ORDERS: the backend rejects a list that has one of them but not ORDERS. */
export const ORDERS_DEPENDENT_MODULES = ["KITCHEN", "SALON", "TABLES"] as const satisfies readonly PlanModule[];

/** What the super admin reads for each module: a short name and what the module covers. */
export const PLAN_MODULE_INFO: Record<PlanModule, { label: string; hint: string }> = {
  ORDERS: {
    label: "Pedidos y caja",
    hint: "Tomar, cobrar y seguir pedidos, y la caja. Comandas y cocina, Salón y Mesas y mozos lo necesitan",
  },
  KITCHEN: {
    label: "Comandas y cocina",
    hint: "KDS, comandas y áreas de producción. Requiere Pedidos y caja",
  },
  SALON: { label: "Salón", hint: "Plano del salón y seguimiento de ocupación. Requiere Pedidos y caja" },
  TABLES: {
    label: "Mesas y mozos",
    hint: "Mesas, mozos, QR de mesa y pedidos desde la mesa. Requiere Pedidos y caja",
  },
};

/** What leaving a module out of a plan means for the restaurants on it. */
export const PLAN_MODULES_NOT_INCLUDED_NOTE =
  "Lo que no esté incluido se oculta en el panel del restaurante y no genera datos (pedidos, comandas, mesas...). " +
  "Con todos los módulos apagados, el plan es solo la carta online.";

/** What a plan with no module at all is: valid, and the restaurant only has its online menu. */
export const PLAN_NO_MODULES_NOTE =
  "Sin ningún módulo, este plan es válido: el restaurante solo tiene la carta online y no puede tomar ni cobrar pedidos.";

/** The short name of a plan with no modules, for the plans table. */
export const PLAN_ONLINE_MENU_ONLY_LABEL = "Solo carta online";

/** The name of the plan flag `manualOrdersOnly`: the switch in the plan dialog and the label in the plans table. */
export const PLAN_MANUAL_ORDERS_ONLY_LABEL = "Solo pedidos manuales";

/**
 * What `manualOrdersOnly` means for the restaurants on the plan: the staff loads the orders by hand, so the public menu is
 * browse-only (no orders from diners), nothing is charged online and the full-operation areas are left out.
 */
export const PLAN_MANUAL_ORDERS_ONLY_HINT =
  "El restaurante carga los pedidos a mano: la carta pública es solo para ver (los comensales no piden), " +
  "no hay pagos online y no incluye stock, proveedores, usuarios del personal, clientes ni estadísticas.";

/** Shown when the plan is manual-only and also includes kitchen, salon or tables (see `hasOrdersDependentModules`). */
export const PLAN_MANUAL_ORDERS_ONLY_MODULES_WARNING =
  "Este plan solo carga pedidos a mano: no suma cocina, salón ni mesas. Conviene dejar incluido solo Pedidos y caja.";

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

/**
 * True when the list has KITCHEN, SALON or TABLES without ORDERS: the combination the backend answers
 * 400 `ordersRequiredForModules` to. An empty list, or one with only ORDERS, is fine.
 */
export function isMissingOrdersModule(modules: readonly string[]): boolean {
  return !modules.includes("ORDERS") && hasOrdersDependentModules(modules);
}

/** True when the list includes KITCHEN, SALON or TABLES: what a manual-only plan does not add (see `PLAN_MANUAL_ORDERS_ONLY_MODULES_WARNING`). */
export function hasOrdersDependentModules(modules: readonly string[]): boolean {
  return ORDERS_DEPENDENT_MODULES.some((module) => modules.includes(module));
}

/**
 * The list after turning one module on or off, keeping it valid. Turning ORDERS off also turns KITCHEN,
 * SALON and TABLES off (they cannot exist without it); turning one of those on also turns ORDERS on.
 * The dialog does not let a dependent module be turned on while ORDERS is off, so the second rule is
 * the safety net that keeps the result valid whoever calls this.
 */
export function setPlanModule(modules: readonly string[], module: PlanModule, on: boolean): PlanModule[] {
  const next = new Set<string>(modules);
  if (on) {
    next.add(module);
    if (module !== "ORDERS") next.add("ORDERS");
  } else {
    next.delete(module);
    if (module === "ORDERS") ORDERS_DEPENDENT_MODULES.forEach((dependent) => next.delete(dependent));
  }
  return toCanonicalPlanModules(Array.from(next));
}
