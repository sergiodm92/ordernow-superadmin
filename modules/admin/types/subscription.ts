import type { Plan } from "./plan";

export type SubscriptionStatus = "ACTIVE" | "PAST_DUE" | "CANCELED" | "EXPIRED" | "SUSPENDED";
export type PaymentProvider = "STRIPE" | "MERCADO_PAGO";

/**
 * La suscripción de un usuario, como la devuelve GET /subscriptions/admin/users. Los límites de los
 * establecimientos de un dueño y de quienes trabajan en ellos salen del plan de ESTA suscripción.
 */
export interface UserSubscription {
  /** Ausente solo en la FREE implícita, que este endpoint no devuelve. */
  id?: string;
  userId: string;
  plan: Plan;
  status: SubscriptionStatus;
  /** null cuando nadie cobra la suscripción: FREE o un plan asignado a mano. */
  paymentProvider?: PaymentProvider | null;
  currentPeriodEnd?: string | null;
  yearlyBilling: boolean;
  /**
   * Only for a plan assigned to the OWNER by hand (a paid plan nobody bills, ACTIVE or CANCELED): the instant after which
   * it entitles nothing (the end of its month plus 5 days of grace if ACTIVE, the end of its month if CANCELED). It can be in
   * the PAST: a lapsed row keeps reading ACTIVE, so it is compared with the clock (`isAssignedPlanInForce`). null for every
   * other subscription. `types/api.generated.ts` predates this field, hence it is written here.
   */
  assignedPlanCoveredUntil?: string | null;
}

/**
 * What the plan cell and the "Quitar plan asignado" dialog read from a subscription: the plan's type and name, its state,
 * who bills it and until when an assigned plan covers.
 * A `UserSubscription` has all of it, and so does the plan that comes with an establishment's owner.
 */
export type SubscriptionSummary = Pick<UserSubscription, "status" | "paymentProvider" | "assignedPlanCoveredUntil"> & {
  plan: Pick<Plan, "planType" | "displayName">;
};
