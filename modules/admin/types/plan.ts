import type { Schemas } from "@/types/api";
import type { PlanModule } from "../utils/planModules";

// `types/api.generated.ts` predates the `includedModules` field of the plan DTOs, so it is added here
// by intersection. Once the generated file carries it, the intersections below become redundant.

/**
 * A plan as GET /plans returns it: limits (-1 = unlimited), USD reference prices, the ARS prices Mercado
 * Pago charges and the modules the plan includes (an empty list is a plan with no modules).
 */
export type Plan = Schemas["PlanDto"] & { includedModules: PlanModule[] };

/** POST /plans body. Without `includedModules` the backend includes every module. */
export type CreatePlanDto = Schemas["CreatePlanDto"] & { includedModules?: PlanModule[] };

/**
 * PUT /plans/{id} body: a partial update. The backend rejects `planType` with 400 (the type of a
 * plan never changes). In the ARS prices `null` clears the price and omitting them keeps it.
 * `includedModules` replaces the whole list (an empty list is allowed); omitting it keeps the current one.
 */
export type UpdatePlanPayload = Schemas["UpdatePlanDto"] & { includedModules?: PlanModule[] };

/** The update payload plus the plan id that goes in the URL. */
export type UpdatePlanDto = UpdatePlanPayload & { id: number };
