import type { Schemas } from "@/types/api";
import type { PlanModule } from "../utils/planModules";

/**
 * A plan as GET /plans returns it: limits (-1 = unlimited, `maxMenus` is the most menus, "cartas", a
 * restaurant can have), USD reference prices, the ARS prices Mercado Pago charges, the modules the plan
 * includes (an empty list is a plan with no modules: online menu only) and what the public pricing page
 * says about it (recommended, sellable, the feature checklist, the support level and the two extras: the courier app,
 * `deliveryAddonPriceArs`, and the electronic invoicing, `invoicingAddonPriceArs`). `manualOrdersOnly` is true for a plan
 * whose restaurants load the orders by hand: browse-only public menu, no online payments, no stock, suppliers, staff
 * users, customers or statistics. The generated types do not carry it yet, so it is declared here like `maxMenus`.
 */
export type Plan = Schemas["PlanDto"] & { includedModules: PlanModule[]; maxMenus: number; manualOrdersOnly: boolean };

type CreatePlanSchema = Schemas["CreatePlanDto"];

/**
 * What the backend fills in when a POST /plans body leaves it out. The generated type marks these as
 * required because the schema carries their `default`, but sending them is optional.
 */
type DefaultedCreateField = "maxMenus" | "recommended" | "sellable" | "supportWhatsapp";

/**
 * POST /plans body. Without `includedModules` the backend includes every module; without `maxMenus`, unlimited; without
 * `manualOrdersOnly`, false (the plan takes orders from the public menu as well).
 */
export type CreatePlanDto = Omit<CreatePlanSchema, DefaultedCreateField | "includedModules"> &
  Partial<Pick<CreatePlanSchema, DefaultedCreateField>> & { includedModules?: PlanModule[]; manualOrdersOnly?: boolean };

/**
 * PUT /plans/{id} body: a partial update. The backend rejects `planType` with 400 (the type of a
 * plan never changes). In the ARS prices and in `deliveryAddonPriceArs` / `invoicingAddonPriceArs` `null` clears
 * the price and omitting it keeps it; `supportOnboarding: null` leaves the plan with no support at all.
 * `includedModules` replaces the whole list (an empty list is allowed); omitting it keeps the current one.
 * Omitting `maxMenus` keeps the current limit; omitting `manualOrdersOnly` keeps the current value.
 */
export type UpdatePlanPayload = Omit<Schemas["UpdatePlanDto"], "includedModules"> & {
  includedModules?: PlanModule[];
  manualOrdersOnly?: boolean;
};

/** The update payload plus the plan id that goes in the URL. */
export type UpdatePlanDto = UpdatePlanPayload & { id: number };
