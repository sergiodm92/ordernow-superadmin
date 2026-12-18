import type {
  BillingPayment,
  EstablishmentBilling,
  PageResult,
  PaymentClaim,
  PaymentReceipt,
  Subscriber,
  SubscriptionGrant,
} from "@/modules/billing/types/billing";

/** The receipt of a payment as GET /subscriptions/admin/payments returns it. */
export const makeReceipt = (overrides: Partial<PaymentReceipt> = {}): PaymentReceipt => ({
  fileName: "transferencia.pdf",
  contentType: "application/pdf",
  sizeBytes: 123_456,
  uploadedAt: "2026-12-04T15:20:00.000Z",
  ...overrides,
});

/** A manual, completed payment of La Parrilla: 3 months of Pro at list price. */
export const makePayment = (overrides: Partial<BillingPayment> = {}): BillingPayment => ({
  id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  establishmentId: 12,
  establishmentName: "La Parrilla",
  ownerUserId: "3f2b8c1e-6d4a-4f7b-9a0e-1c2d3e4f5a6b",
  ownerEmail: "juan@laparrilla.com",
  source: "MANUAL",
  status: "COMPLETED",
  method: "BANK_TRANSFER",
  amount: 150000,
  currency: "ARS",
  listAmount: 150000,
  discountPercent: null,
  discountSource: null,
  grantId: null,
  planType: "PRO",
  periodStart: "2026-12-05T03:00:00.000Z",
  periodEnd: "2027-03-05T03:00:00.000Z",
  paidAt: "2026-12-04T15:00:00.000Z",
  reference: "OP-123",
  notes: null,
  receipt: null,
  recordedByEmail: "root@ordernow.com",
  voidedAt: null,
  voidReason: null,
  createdAt: "2026-12-04T15:20:00.000Z",
  ...overrides,
});

/** A payment a provider recorded: it names no restaurant, owner, plan or manual field. */
export const makeProviderPayment = (overrides: Partial<BillingPayment> = {}): BillingPayment =>
  makePayment({
    id: "11111111-2222-4333-8444-555555555555",
    establishmentId: null,
    establishmentName: null,
    ownerUserId: null,
    ownerEmail: null,
    source: "STRIPE",
    method: null,
    amount: 19.99,
    currency: "USD",
    listAmount: null,
    planType: null,
    periodStart: null,
    periodEnd: null,
    paidAt: null,
    reference: "pi_123",
    recordedByEmail: null,
    ...overrides,
  });

export const makeGrant = (overrides: Partial<SubscriptionGrant> = {}): SubscriptionGrant => ({
  id: "6f1c2b8e-4d3a-4f5b-9c7e-2a1b3c4d5e6f",
  establishmentId: 12,
  establishmentName: "La Parrilla",
  ownerUserId: "3f2b8c1e-6d4a-4f7b-9a0e-1c2d3e4f5a6b",
  ownerEmail: "juan@laparrilla.com",
  type: "FREE_PERIOD",
  planType: "PRO",
  percent: null,
  startsAt: "2026-12-05T00:00:00.000Z",
  endsAt: "2027-03-05T00:00:00.000Z",
  effectiveEnd: "2027-03-05T00:00:00.000Z",
  state: "ACTIVE",
  reason: "Socio de lanzamiento: tres meses de regalo",
  grantedByEmail: "root@ordernow.com",
  revokedAt: null,
  revokedByEmail: null,
  revokeReason: null,
  createdAt: "2026-12-04T15:20:00.000Z",
  ...overrides,
});

/** GET /subscriptions/admin/establishments/{id}/billing: a restaurant paid up with Pro, no grants, three plans priced. */
export const makeBilling = (overrides: Partial<EstablishmentBilling> = {}): EstablishmentBilling => ({
  establishmentId: 12,
  establishmentName: "La Parrilla",
  ownerUserId: "3f2b8c1e-6d4a-4f7b-9a0e-1c2d3e4f5a6b",
  ownerEmail: "juan@laparrilla.com",
  entitlement: {
    state: "ACTIVE",
    source: "MANUAL_PAYMENT",
    planType: "PRO",
    lastPlanType: null,
    coveredUntil: "2027-03-05T03:00:00.000Z",
    subscriptionId: null,
    paymentId: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
    grantId: null,
  },
  grants: [],
  payments: [],
  quote: {
    prices: [
      { planType: "BASIC", displayName: "Basic", monthlyPriceArs: 20000 },
      { planType: "PRO", displayName: "Pro", monthlyPriceArs: 50000 },
      { planType: "ENTERPRISE", displayName: "Enterprise", monthlyPriceArs: null },
    ],
    discount: null,
    nextPeriodStart: "2027-03-05T03:00:00.000Z",
  },
  cancellation: null,
  ...overrides,
});

/**
 * The billing of a restaurant nothing covers: LOCKED, no plan, no coverage. `lastPlanType` null by default (nothing ever
 * covered it); pass the plan of its last coverage for one that ran out.
 */
export const makeLockedBilling = (overrides: Partial<EstablishmentBilling> = {}, lastPlanType: EstablishmentBilling["entitlement"]["lastPlanType"] = null): EstablishmentBilling =>
  makeBilling({
    entitlement: { state: "LOCKED", source: null, planType: null, lastPlanType, coveredUntil: null, subscriptionId: null, paymentId: null, grantId: null },
    quote: {
      prices: [
        { planType: "BASIC", displayName: "Basic", monthlyPriceArs: 20000 },
        { planType: "PRO", displayName: "Pro", monthlyPriceArs: 50000 },
        { planType: "ENTERPRISE", displayName: "Enterprise", monthlyPriceArs: null },
      ],
      discount: null,
      nextPeriodStart: "2026-12-04T18:00:00.000Z",
    },
    ...overrides,
  });

/**
 * The billing of a restaurant nothing covered where the FREE plan is on: ACTIVE on the FREE plan (`source` FREE_PLAN), with
 * no payment, no end date and no `lastPlanType` (the backend only sends that one when LOCKED). BASIC, the lowest paid tier, is
 * the first plan on the price list, so a form that suggested "the first plan with a price" would pick it.
 */
export const makeFreePlanBilling = (overrides: Partial<EstablishmentBilling> = {}): EstablishmentBilling =>
  makeBilling({
    entitlement: { state: "ACTIVE", source: "FREE_PLAN", planType: "FREE", lastPlanType: null, coveredUntil: null, subscriptionId: null, paymentId: null, grantId: null },
    quote: {
      prices: [
        { planType: "BASIC", displayName: "Basic", monthlyPriceArs: 20000 },
        { planType: "LIGHT", displayName: "Light", monthlyPriceArs: 10000 },
        { planType: "PRO", displayName: "Pro", monthlyPriceArs: 50000 },
        { planType: "ENTERPRISE", displayName: "Enterprise", monthlyPriceArs: null },
      ],
      discount: null,
      nextPeriodStart: "2026-12-04T18:00:00.000Z",
    },
    ...overrides,
  });

export const makePage = <T,>(content: T[], overrides: Partial<PageResult<T>> = {}): PageResult<T> => ({
  content,
  totalElements: content.length,
  totalPages: content.length === 0 ? 0 : 1,
  size: 20,
  number: 0,
  ...overrides,
});

/**
 * GET /subscriptions/admin/payment-claims: a PENDING receipt La Parrilla's owner sent for a transfer, with a note. It asks
 * for no plan (`requestedPlanType` and `requestedMonths` null, as on a receipt sent before the owner could pick one):
 * pass both to build one that does.
 */
export const makePaymentClaim = (overrides: Partial<PaymentClaim> = {}): PaymentClaim => ({
  id: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e",
  establishmentId: 12,
  establishmentName: "La Parrilla",
  ownerUserId: "3f2b8c1e-6d4a-4f7b-9a0e-1c2d3e4f5a6b",
  ownerEmail: "juan@laparrilla.com",
  ownerName: "Juan Pérez",
  submittedByEmail: "juan@laparrilla.com",
  submittedByName: "Juan Pérez",
  submittedAt: "2026-12-03T15:30:00.000Z",
  note: "Transferencia del Banco Nación, 1 mes del plan Pro",
  requestedPlanType: null,
  requestedMonths: null,
  status: "PENDING",
  receipt: makeReceipt({ fileName: "transferencia-diciembre.pdf", uploadedAt: "2026-12-03T15:30:00.000Z" }),
  reviewedAt: null,
  reviewedByEmail: null,
  rejectReason: null,
  paymentId: null,
  ...overrides,
});

/** A restaurant paid by hand on Pro, up to date: the row GET /subscriptions/admin/subscribers gives for La Parrilla. */
export const makeSubscriber = (overrides: Partial<Subscriber> = {}): Subscriber => ({
  establishmentId: 12,
  establishmentName: "La Parrilla",
  ownerUserId: "3f2b8c1e-6d4a-4f7b-9a0e-1c2d3e4f5a6b",
  ownerEmail: "juan@laparrilla.com",
  ownerName: "Juan Pérez",
  state: "ACTIVE",
  source: "MANUAL_PAYMENT",
  planType: "PRO",
  lockedReason: null,
  coveredUntil: "2027-01-05T00:00:00.000Z",
  paymentMode: "MANUAL",
  nextPaymentAt: "2027-01-05T00:00:00.000Z",
  amountDue: 135000,
  cancellation: null,
  lastPayment: { paidAt: "2026-12-04T15:00:00.000Z", amount: 135000, currency: "ARS", periodEnd: "2027-01-05T00:00:00.000Z" },
  pendingClaim: false,
  ...overrides,
});

/** A restaurant LOCKED because its payment ran out (and its grace with it). */
export const makeUnpaidSubscriber = (overrides: Partial<Subscriber> = {}): Subscriber =>
  makeSubscriber({
    state: "LOCKED",
    source: null,
    planType: null,
    lockedReason: "UNPAID",
    coveredUntil: null,
    paymentMode: "NONE",
    nextPaymentAt: null,
    ...overrides,
  });
