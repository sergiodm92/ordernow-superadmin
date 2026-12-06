import type { Schemas } from "@/types/api";

// Mirrors the backend's billing DTOs (GET/POST/PUT /subscriptions/admin/...). Regenerate
// types/api.generated.ts with `npm run gen:api` when the contract changes.

/** One row of GET /subscriptions/admin/payments: a payment of any source (manual, Stripe or Mercado Pago). */
export type BillingPayment = Schemas["BillingPaymentDto"];
export type PaymentReceipt = Schemas["PaymentReceiptDto"];
export type SubscriptionGrant = Schemas["SubscriptionGrantDto"];

/** GET /subscriptions/admin/establishments/{id}/billing. */
export type EstablishmentBilling = Schemas["EstablishmentBillingDto"];
export type EstablishmentEntitlement = Schemas["EstablishmentEntitlementDto"];
export type BillingQuote = Schemas["BillingQuoteDto"];
export type BillingQuotePrice = Schemas["BillingQuotePriceDto"];
export type BillingQuoteDiscount = Schemas["BillingQuoteDiscountDto"];

export type EntitlementState = Schemas["EntitlementState"];
export type EntitlementSource = Schemas["EntitlementSource"];
export type BillablePlanType = Schemas["BillablePlanType"];
export type ManualPaymentMethod = Schemas["ManualPaymentMethod"];
export type SubscriptionPaymentSource = Schemas["SubscriptionPaymentSource"];
export type SubscriptionPaymentStatus = Schemas["SubscriptionPaymentStatus"];
export type PaymentDiscountSource = Schemas["PaymentDiscountSource"];
export type SubscriptionGrantType = Schemas["SubscriptionGrantType"];
export type SubscriptionGrantState = Schemas["SubscriptionGrantState"];

/**
 * One row of GET /subscriptions/admin/payment-claims: the receipt of a transfer the administrators of a restaurant
 * sent, waiting for OrderNow (PENDING), or already confirmed (it became a payment) or rejected (with a reason).
 */
export type PaymentClaim = Schemas["PaymentClaimDto"];
export type PaymentClaimStatus = Schemas["PaymentClaimStatus"];
/** POST /subscriptions/admin/payment-claims/{claimId}/confirm answers the claim and the payment it registered. */
export type ConfirmedPaymentClaim = Schemas["ConfirmedPaymentClaimDto"];

/** The bodies the panel sends. The backend rejects any key it does not declare (forbidNonWhitelisted). */
export type RegisterManualPaymentBody = Schemas["RegisterManualPaymentDto"];
export type CreateGrantsBody = Schemas["CreateSubscriptionGrantsDto"];
/** The body of "Registrar pago" without `establishmentId`: the restaurant is the one that sent the receipt. */
export type ConfirmPaymentClaimBody = Schemas["ConfirmPaymentClaimDto"];

/** A 0-based page, as the billing lists answer it. */
export interface PageResult<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  /** 0-based index of this page. */
  number: number;
}

/**
 * One row of GET /subscriptions/admin/subscribers: a restaurant and where it stands with its subscription, worked
 * out by the backend at the moment of the request (the same answer the restaurant's own billing screen reads).
 */
export type Subscriber = Schemas["SubscriberDto"];
export type SubscriberLastPayment = Schemas["SubscriberLastPaymentDto"];
export type LockedReason = Schemas["LockedReason"];
