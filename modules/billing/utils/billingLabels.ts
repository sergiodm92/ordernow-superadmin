import type { StatusPillTone } from "@/components/common/StatusPill";
import { planTypeLabel } from "@/modules/admin/utils/establishmentDetail";
import type {
  BillablePlanType,
  EntitlementSource,
  EntitlementState,
  ManualPaymentMethod,
  PaymentClaim,
  PaymentClaimStatus,
  PaymentDiscountSource,
  SubscriptionGrantState,
  SubscriptionGrantType,
  SubscriptionPaymentSource,
  SubscriptionPaymentStatus,
} from "../types/billing";

export { planTypeLabel };

/** The plans a restaurant can pay for, lowest tier first (FREE is not sold: it is a fallback, never charged). */
export const BILLABLE_PLAN_TYPES: readonly BillablePlanType[] = ["LIGHT", "BASIC", "PRO", "ENTERPRISE"];

// ---- Payments ----

/** Bank transfer and cash first: they are what is registered at launch. */
export const PAYMENT_METHODS: readonly ManualPaymentMethod[] = ["BANK_TRANSFER", "CASH", "MERCADO_PAGO_LINK", "OTHER"];

const PAYMENT_METHOD_LABELS: Record<ManualPaymentMethod, string> = {
  BANK_TRANSFER: "Transferencia bancaria",
  CASH: "Efectivo",
  MERCADO_PAGO_LINK: "Link de Mercado Pago",
  OTHER: "Otro",
};

export const paymentMethodLabel = (method: string): string => PAYMENT_METHOD_LABELS[method as ManualPaymentMethod] ?? method;

export const PAYMENT_SOURCES: readonly SubscriptionPaymentSource[] = ["MANUAL", "MERCADO_PAGO", "STRIPE"];

const PAYMENT_SOURCE_LABELS: Record<SubscriptionPaymentSource, string> = {
  MANUAL: "Registrado a mano",
  MERCADO_PAGO: "Mercado Pago",
  STRIPE: "Stripe",
};

export const paymentSourceLabel = (source: string): string => PAYMENT_SOURCE_LABELS[source as SubscriptionPaymentSource] ?? source;

export const PAYMENT_STATUSES: readonly SubscriptionPaymentStatus[] = ["COMPLETED", "VOIDED", "FAILED", "PENDING", "REFUNDED"];

const PAYMENT_STATUS_LABELS: Record<SubscriptionPaymentStatus, string> = {
  COMPLETED: "Cobrado",
  VOIDED: "Anulado",
  FAILED: "Fallido",
  PENDING: "Pendiente",
  REFUNDED: "Reembolsado",
};

export const paymentStatusLabel = (status: string): string => PAYMENT_STATUS_LABELS[status as SubscriptionPaymentStatus] ?? status;

const PAYMENT_STATUS_TONES: Record<SubscriptionPaymentStatus, StatusPillTone> = {
  COMPLETED: "success",
  VOIDED: "neutral",
  FAILED: "danger",
  PENDING: "warning",
  REFUNDED: "info",
};

export const paymentStatusTone = (status: string): StatusPillTone => PAYMENT_STATUS_TONES[status as SubscriptionPaymentStatus] ?? "neutral";

const DISCOUNT_SOURCE_LABELS: Record<PaymentDiscountSource, string> = {
  GRANT: "Bonificación",
  MULTI_LOCATION: "Varios locales",
};

export const discountSourceLabel = (source: string): string => DISCOUNT_SOURCE_LABELS[source as PaymentDiscountSource] ?? source;

// ---- Grants ----

export const GRANT_TYPES: readonly SubscriptionGrantType[] = ["FREE_PERIOD", "PERCENT_DISCOUNT"];

const GRANT_TYPE_LABELS: Record<SubscriptionGrantType, string> = {
  FREE_PERIOD: "Meses gratis",
  PERCENT_DISCOUNT: "Descuento",
};

export const grantTypeLabel = (type: string): string => GRANT_TYPE_LABELS[type as SubscriptionGrantType] ?? type;

export const GRANT_STATES: readonly SubscriptionGrantState[] = ["ACTIVE", "SCHEDULED", "ENDED", "REVOKED"];

const GRANT_STATE_LABELS: Record<SubscriptionGrantState, string> = {
  ACTIVE: "Vigente",
  SCHEDULED: "Programada",
  ENDED: "Finalizada",
  REVOKED: "Revocada",
};

export const grantStateLabel = (state: string): string => GRANT_STATE_LABELS[state as SubscriptionGrantState] ?? state;

const GRANT_STATE_TONES: Record<SubscriptionGrantState, StatusPillTone> = {
  ACTIVE: "success",
  SCHEDULED: "info",
  ENDED: "neutral",
  REVOKED: "danger",
};

export const grantStateTone = (state: string): StatusPillTone => GRANT_STATE_TONES[state as SubscriptionGrantState] ?? "neutral";

/** "Plan Pro gratis" or "30 % de descuento": what a grant gives, in one phrase. */
export const grantBenefitLabel = (grant: { type: string; planType?: string | null; percent?: number | null }): string => {
  if (grant.type === "FREE_PERIOD") return grant.planType ? `Plan ${planTypeLabel(grant.planType)} gratis` : "Plan gratis";
  return grant.percent != null ? `${grant.percent} % de descuento` : "Descuento";
};

// ---- Payment claims (receipts the restaurants send) ----

const PAYMENT_CLAIM_STATUS_LABELS: Record<PaymentClaimStatus, string> = {
  PENDING: "Pendiente",
  CONFIRMED: "Confirmado",
  REJECTED: "Rechazado",
};

export const paymentClaimStatusLabel = (status: string): string => PAYMENT_CLAIM_STATUS_LABELS[status as PaymentClaimStatus] ?? status;

const PAYMENT_CLAIM_STATUS_TONES: Record<PaymentClaimStatus, StatusPillTone> = {
  PENDING: "warning",
  CONFIRMED: "success",
  REJECTED: "danger",
};

export const paymentClaimStatusTone = (status: string): StatusPillTone => PAYMENT_CLAIM_STATUS_TONES[status as PaymentClaimStatus] ?? "neutral";

/** The status filter of the receipts page, in the order it is shown: the queue to review first. */
export const PAYMENT_CLAIMS_STATUS_FILTERS: readonly { value: PaymentClaimStatus | "ALL"; label: string }[] = [
  { value: "PENDING", label: "Pendientes" },
  { value: "CONFIRMED", label: "Confirmados" },
  { value: "REJECTED", label: "Rechazados" },
  { value: "ALL", label: "Todos" },
];

/** "1 mes" or "12 meses": the months a restaurant says its receipt pays for. */
export const requestedMonthsLabel = (months: number): string => (months === 1 ? "1 mes" : `${months} meses`);

/**
 * What the restaurant says its receipt pays for, in one phrase ("Light · 12 meses"), or null when it did not say (a
 * receipt sent before the owner picked a plan, or without picking one). It is only what they asked for: confirming
 * the receipt does not read it, the admin still chooses the plan and the months.
 */
export const claimRequestLabel = (claim: Pick<PaymentClaim, "requestedPlanType" | "requestedMonths">): string | null => {
  const parts = [
    claim.requestedPlanType ? planTypeLabel(claim.requestedPlanType) : null,
    claim.requestedMonths ? requestedMonthsLabel(claim.requestedMonths) : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(" · ") : null;
};

// ---- Entitlement of a restaurant ----

const ENTITLEMENT_STATE_LABELS: Record<EntitlementState, string> = {
  ACTIVE: "Activo",
  GRACE: "En gracia",
  ENDING: "Por terminar",
  BONIFIED: "Bonificado",
  LOCKED: "Bloqueado",
};

export const entitlementStateLabel = (state: string): string => ENTITLEMENT_STATE_LABELS[state as EntitlementState] ?? state;

const ENTITLEMENT_STATE_TONES: Record<EntitlementState, StatusPillTone> = {
  ACTIVE: "success",
  GRACE: "warning",
  ENDING: "warning",
  BONIFIED: "info",
  LOCKED: "danger",
};

export const entitlementStateTone = (state: string): StatusPillTone => ENTITLEMENT_STATE_TONES[state as EntitlementState] ?? "neutral";

const ENTITLEMENT_STATE_HELP: Record<EntitlementState, string> = {
  ACTIVE:
    "Tiene un plan pago en vigencia: una suscripción al día, el mes de un plan que asignó OrderNow o un pago registrado a mano cuyo período está corriendo. Donde el plan Free está activado, también lo está un restaurante que nada cubrió y queda en ese plan.",
  GRACE:
    "El pago está atrasado pero se tolera unos días: sigue con su plan. Si lo cubría un pago registrado a mano o el mes de un plan asignado por OrderNow, son 5 días desde que terminó; después queda bloqueado.",
  ENDING: "Canceló su suscripción pero ya pagó hasta el fin del período: sigue con su plan hasta esa fecha.",
  BONIFIED: "Tiene un período gratis otorgado por OrderNow.",
  LOCKED: "Nada le da derecho a un plan: no tiene pagos, suscripción ni bonificación vigentes. El restaurante está bloqueado.",
};

export const entitlementStateHelp = (state: string): string => ENTITLEMENT_STATE_HELP[state as EntitlementState] ?? "";

const ENTITLEMENT_SOURCE_LABELS: Record<EntitlementSource, string> = {
  SUBSCRIPTION: "Suscripción del dueño (la cobra Stripe o Mercado Pago, o es un plan asignado por OrderNow)",
  MANUAL_PAYMENT: "Pago registrado a mano",
  GRANT: "Bonificación de meses gratis",
  FREE_PLAN: "Plan Free (sin suscripción, pago ni bonificación)",
};

export const entitlementSourceLabel = (source: string): string => ENTITLEMENT_SOURCE_LABELS[source as EntitlementSource] ?? source;
