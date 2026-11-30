import type { Schemas } from "@/types/api";

/** A plan as GET /plans returns it: limits (-1 = unlimited), USD reference prices and the ARS prices Mercado Pago charges. */
export type Plan = Schemas["PlanDto"];

/** POST /plans body. */
export type CreatePlanDto = Schemas["CreatePlanDto"];

/**
 * PUT /plans/{id} body: a partial update. The backend rejects `planType` with 400 (the type of a
 * plan never changes). In the ARS prices `null` clears the price and omitting them keeps it.
 */
export type UpdatePlanPayload = Schemas["UpdatePlanDto"];

/** The update payload plus the plan id that goes in the URL. */
export type UpdatePlanDto = UpdatePlanPayload & { id: number };
