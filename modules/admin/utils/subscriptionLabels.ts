import type { PaymentProvider, SubscriptionStatus, UserSubscription } from "../types/subscription";

export const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  ACTIVE: "Activo",
  PAST_DUE: "Pago vencido",
  CANCELED: "Cancelado",
  SUSPENDED: "Suspendido",
  EXPIRED: "Vencido",
};

export const PROVIDER_LABELS: Record<PaymentProvider, string> = {
  STRIPE: "Stripe",
  MERCADO_PAGO: "Mercado Pago",
};

export const statusLabel = (status: string): string => STATUS_LABELS[status as SubscriptionStatus] ?? status;

export const providerLabel = (provider: string): string => PROVIDER_LABELS[provider as PaymentProvider] ?? provider;

/** `assignedPlanCoveredUntil` as a time, or null when the backend sent none (or something that is not a date). */
const coveredUntilMs = (subscription?: Pick<UserSubscription, "assignedPlanCoveredUntil"> | null): number | null => {
  const coveredUntil = subscription?.assignedPlanCoveredUntil;
  if (!coveredUntil) return null;
  const end = new Date(coveredUntil).getTime();
  return Number.isFinite(end) ? end : null;
};

/**
 * A plan that was assigned to the OWNER by hand (before plans became per restaurant) and still covers their establishments.
 * The backend says it: `assignedPlanCoveredUntil` is the instant after which that plan entitles nothing (the end of its
 * month plus 5 days of grace if the row is ACTIVE, the end of its month if it is CANCELED), and it is null for FREE, for a
 * plan a provider bills and for any other state. It can be in the PAST: a lapsed row keeps reading ACTIVE. So the plan is in
 * force exactly while that date is ahead of `now`, and the month and grace are never worked out here. A backend that does
 * not send the field counts as "not in force". `PUT /subscriptions/admin/users/:userId/plan` with FREE takes it back.
 */
export const isAssignedPlanInForce = (
  subscription?: Pick<UserSubscription, "assignedPlanCoveredUntil"> | null,
  now: Date = new Date()
): boolean => {
  const end = coveredUntilMs(subscription);
  return end !== null && end > now.getTime();
};

/** An assigned plan (the backend sent its end) that no longer covers anything: its end is not ahead of `now`. */
export const isAssignedPlanLapsed = (
  subscription?: Pick<UserSubscription, "assignedPlanCoveredUntil"> | null,
  now: Date = new Date()
): boolean => {
  const end = coveredUntilMs(subscription);
  return end !== null && end <= now.getTime();
};
