import type { StatusPillTone } from "@/components/common/StatusPill";
import { planTypeLabel } from "@/modules/admin/utils/establishmentDetail";
import type {
  BillablePlanType,
  EntitlementSource,
  EntitlementState,
  ManualPaymentMethod,
  PaymentDiscountSource,
  SubscriptionGrantState,
  SubscriptionGrantType,
  SubscriptionPaymentSource,
  SubscriptionPaymentStatus,
} from "../types/billing";

export { planTypeLabel };

/** The plans a restaurant can pay for (FREE is not sold: a restaurant with no paid plan is locked). */
export const BILLABLE_PLAN_TYPES: readonly BillablePlanType[] = ["BASIC", "PRO", "ENTERPRISE"];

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
  ACTIVE: "Tiene un plan pago en vigencia: una suscripción al día o un pago manual cuyo período está corriendo.",
  GRACE: "El pago está atrasado pero se tolera unos días: sigue con su plan.",
  ENDING: "Canceló su suscripción pero ya pagó hasta el fin del período: sigue con su plan hasta esa fecha.",
  BONIFIED: "Tiene un período gratis otorgado por OrderNow.",
  LOCKED: "Nada le da derecho a un plan: no tiene pagos, suscripción ni bonificación vigentes. El restaurante está bloqueado.",
};

export const entitlementStateHelp = (state: string): string => ENTITLEMENT_STATE_HELP[state as EntitlementState] ?? "";

const ENTITLEMENT_SOURCE_LABELS: Record<EntitlementSource, string> = {
  SUBSCRIPTION: "Suscripción con un proveedor (Stripe o Mercado Pago)",
  MANUAL_PAYMENT: "Pago registrado a mano",
  GRANT: "Bonificación de meses gratis",
};

export const entitlementSourceLabel = (source: string): string => ENTITLEMENT_SOURCE_LABELS[source as EntitlementSource] ?? source;
