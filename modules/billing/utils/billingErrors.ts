import { getApiErrorCode, getApiErrorContext, getApiErrorMessage, getApiErrorStatus } from "@/modules/admin/utils/apiError";
import { planTypeLabel } from "@/modules/admin/utils/establishmentDetail";
import { providerLabel } from "@/modules/admin/utils/subscriptionLabels";

// The backend's own text for these refusals is English and written for developers. Each one has a stable
// `code`, so the panel words it in Spanish. A failure with no wording here (a 400 that names a field, a
// network error) keeps the axios interceptor's toast: see `isWordedBillingError`.

interface BillingErrorOptions {
  /** Names of the restaurants of the request, to say which one a refusal is about. */
  establishmentNames?: ReadonlyMap<number, string>;
}

const stringOf = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);

const billedByProviderMessage = (context: Record<string, unknown> | undefined): string => {
  const name = stringOf(context?.establishmentName);
  const provider = stringOf(context?.paymentProvider);
  const subject = name ? `El dueño de «${name}»` : "El dueño del restaurante";
  const biller = provider ? `cobra ${providerLabel(provider)}` : "cobra con un proveedor (Stripe o Mercado Pago)";
  return `${subject} tiene una suscripción que ${biller}. Tiene que cancelarla él mismo antes de poder registrar pagos o bonificaciones a mano: nunca puede haber dos cobradores para un restaurante. No se guardó nada.`;
};

const overlapMessage = (context: Record<string, unknown> | undefined, names?: ReadonlyMap<number, string>): string => {
  const id = Number(context?.establishmentId);
  const name = Number.isFinite(id) ? names?.get(id) : undefined;
  const subject = name ? `«${name}»` : "Uno de los restaurantes";
  return `${subject} ya tiene una bonificación del mismo tipo cuyo período se superpone con el que elegiste. Un restaurante solo puede tener una de meses gratis y una de descuento a la vez: revoca la que está vigente o elige otras fechas. No se creó ninguna.`;
};

/** `context.status` says what became of the receipt: confirmed (the payment exists) or rejected. */
const claimNotPendingMessage = (context: Record<string, unknown> | undefined): string => {
  const status = stringOf(context?.status);
  if (status === "CONFIRMED") {
    return "Este comprobante ya estaba confirmado (quizás por otro administrador): su pago ya está registrado. No se registró otro.";
  }
  if (status === "REJECTED") return "Este comprobante ya estaba rechazado (quizás por otro administrador). No se guardó nada.";
  return "Este comprobante ya no está pendiente: otro administrador lo confirmó o lo rechazó. No se guardó nada.";
};

const INACTIVE_PLAN_PATTERN = /^The plan ([A-Z_]+) is inactive$/;

/**
 * The 400 of a plan that exists but is not active (a free-months grant of the seeded LIGHT plan, say). The backend gives
 * it only the generic code "400", so it is told apart by its text.
 */
const inactivePlanMessage = (error: unknown): string | undefined => {
  if (getApiErrorStatus(error) !== 400) return undefined;
  const planType = INACTIVE_PLAN_PATTERN.exec(getApiErrorMessage(error, ""))?.[1];
  if (!planType) return undefined;
  return `El plan ${planTypeLabel(planType)} no está activo, así que no se puede usar. Actívalo en Planes (revisa antes sus límites y precios) o elige otro. No se guardó nada.`;
};

const PLAN_ASSIGNMENT_IS_PER_RESTAURANT_MESSAGE =
  "Un plan se da a un restaurante, no al dueño. Dale meses gratis desde Bonificaciones o registra un pago desde la pestaña Suscripción del restaurante. No se guardó nada.";

const CODE_MESSAGES: Record<string, string> = {
  PLAN_ASSIGNMENT_IS_PER_RESTAURANT: PLAN_ASSIGNMENT_IS_PER_RESTAURANT_MESSAGE,
  SUBSCRIPTION_GRANT_ALREADY_REVOKED: "Esta bonificación ya estaba revocada. Se conserva el motivo de la primera revocación.",
  SUBSCRIPTION_GRANT_ENDED: "Esta bonificación ya terminó por sí sola: no queda nada que revocar.",
  SUBSCRIPTION_PAYMENT_NOT_MANUAL: "Solo los pagos registrados a mano se pueden anular o tener comprobante: este lo registró Stripe o Mercado Pago.",
  SUBSCRIPTION_PAYMENT_ALREADY_VOIDED: "Este pago ya estaba anulado. Se conserva el motivo de la primera anulación.",
  SUBSCRIPTION_PAYMENT_VOIDED: "Este pago está anulado: no admite un comprobante nuevo.",
  PLAN_PRICE_NOT_CONFIGURED: "Este plan todavía no tiene precio mensual en pesos. Cárgalo en Planes antes de registrar un pago. No se guardó nada.",
  INVALID_FILE:
    "El archivo no es un comprobante válido. Se acepta PDF, JPEG, PNG o WebP, y se revisa el contenido del archivo, no su extensión.",
  FILE_TOO_LARGE: "El comprobante pesa más de 10 MB. Elige un archivo más liviano.",
  PRIVATE_STORAGE_NOT_CONFIGURED:
    "Este servidor no tiene el almacenamiento de comprobantes configurado. Los pagos se pueden registrar, pero sin comprobante.",
  PRIVATE_STORAGE_UNAVAILABLE: "El almacenamiento de comprobantes no responde en este momento. Inténtalo de nuevo en unos minutos.",
};

/**
 * The refusal of a billing request in Spanish, or undefined when the panel has no wording for it (then the
 * axios interceptor shows the backend's own message, or its network/timeout text).
 */
export const billingErrorMessage = (error: unknown, options: BillingErrorOptions = {}): string | undefined => {
  const code = getApiErrorCode(error);
  const context = getApiErrorContext(error);

  if (code === "SUBSCRIPTION_BILLED_BY_PROVIDER") return billedByProviderMessage(context);
  if (code === "SUBSCRIPTION_GRANT_OVERLAP") return overlapMessage(context, options.establishmentNames);
  if (code === "PAYMENT_CLAIM_NOT_PENDING") return claimNotPendingMessage(context);
  if (code && code in CODE_MESSAGES) return CODE_MESSAGES[code];
  const inactivePlan = inactivePlanMessage(error);
  if (inactivePlan) return inactivePlan;
  // A body too large can be refused by the server before the app names it: the status is enough.
  if (getApiErrorStatus(error) === 413) return CODE_MESSAGES.FILE_TOO_LARGE;
  return undefined;
};

/** For `skipErrorToast`: true when the panel words this failure itself, so the interceptor must not toast it too. */
export const isWordedBillingError = (error: unknown): boolean => billingErrorMessage(error) !== undefined;

/**
 * The refusal of `PUT /subscriptions/admin/users/:userId/plan` that the panel words itself: a paid plan is not given to an
 * owner (409 `PLAN_ASSIGNMENT_IS_PER_RESTAURANT`). The panel only ever sends FREE now, so this is a safety net. The other
 * refusal of that route, `SUBSCRIPTION_BILLED_BY_PROVIDER`, comes in Spanish from the backend, written for exactly this
 * action (the wording of `billingErrorMessage` is for a restaurant's payment), so it is left to the interceptor's toast.
 */
export const planAssignmentErrorMessage = (error: unknown): string | undefined =>
  getApiErrorCode(error) === "PLAN_ASSIGNMENT_IS_PER_RESTAURANT" ? PLAN_ASSIGNMENT_IS_PER_RESTAURANT_MESSAGE : undefined;

/** For `skipErrorToast` of the plan route: true when the panel words the failure itself. */
export const isWordedPlanAssignmentError = (error: unknown): boolean => planAssignmentErrorMessage(error) !== undefined;

const PAYMENT_CLAIM_GONE_MESSAGE = "No se encontró el comprobante: puede que el restaurante lo haya retirado. No se guardó nada.";

/**
 * The refusal of a confirm or a reject of a receipt: the billing wordings (a provider bills the owner, the plan has no
 * price, it is not pending anymore), plus a 404, which there means the restaurant withdrew the receipt.
 */
export const paymentClaimErrorMessage = (error: unknown): string | undefined =>
  billingErrorMessage(error) ?? (getApiErrorStatus(error) === 404 ? PAYMENT_CLAIM_GONE_MESSAGE : undefined);

export const isWordedPaymentClaimError = (error: unknown): boolean => paymentClaimErrorMessage(error) !== undefined;

/**
 * The receipt can no longer be confirmed nor rejected (someone reviewed it, or the restaurant withdrew it): trying again
 * cannot work, so the dialog stops offering it. A 409 of the registration (a provider, a plan without price) is NOT
 * this: the receipt stays PENDING and the admin can fix the form.
 */
export const isPaymentClaimClosedError = (error: unknown): boolean =>
  getApiErrorCode(error) === "PAYMENT_CLAIM_NOT_PENDING" || getApiErrorStatus(error) === 404;

/**
 * Why a receipt could not be opened. The download answers a binary (a Blob) even for an error, so there
 * is no `code` to read: the status says what happened. `of` is whose receipt it is: a payment's or one a
 * restaurant sent (a claim).
 */
export const receiptDownloadErrorMessage = (error: unknown, of: "payment" | "claim" = "payment"): string => {
  switch (getApiErrorStatus(error)) {
    case 404:
      return of === "claim"
        ? "Este comprobante ya no existe: puede que el restaurante lo haya retirado."
        : "Este pago no tiene comprobante, o ya no existe.";
    case 503:
      return "El almacenamiento de comprobantes no está disponible en este momento. Inténtalo de nuevo en unos minutos.";
    case undefined:
      return "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
    default:
      return "No se pudo abrir el comprobante. Inténtalo de nuevo.";
  }
};
