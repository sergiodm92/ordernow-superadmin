import type { Schemas } from "@/types/api";
import type { PlanModule } from "../utils/planModules";

// `types/api.generated.ts` predates the `includedModules` and `maxMenus` fields of the plan DTOs, so
// they are added here by intersection. Once the generated file carries them, the intersections below
// become redundant.

/**
 * A plan as GET /plans returns it: limits (-1 = unlimited, `maxMenus` is the most menus, "cartas", a
 * restaurant can have), USD reference prices, the ARS prices Mercado Pago charges and the modules the
 * plan includes (an empty list is a plan with no modules: online menu only).
 */
export type Plan = Schemas["PlanDto"] & { includedModules: PlanModule[]; maxMenus: number };

/** POST /plans body. Without `includedModules` the backend includes every module; without `maxMenus`, unlimited. */
export type CreatePlanDto = Schemas["CreatePlanDto"] & { includedModules?: PlanModule[]; maxMenus?: number };

/**
 * PUT /plans/{id} body: a partial update. The backend rejects `planType` with 400 (the type of a
 * plan never changes). In the ARS prices `null` clears the price and omitting them keeps it.
 * `includedModules` replaces the whole list (an empty list is allowed); omitting it keeps the current one.
 * Omitting `maxMenus` keeps the current limit.
 */
export type UpdatePlanPayload = Schemas["UpdatePlanDto"] & { includedModules?: PlanModule[]; maxMenus?: number };

/** The update payload plus the plan id that goes in the URL. */
export type UpdatePlanDto = UpdatePlanPayload & { id: number };
