import api from "@/config/api.axios";
import type { ApiData } from "@/types/api";
import type {
  BillingPayment,
  ConfirmedPaymentClaim,
  ConfirmPaymentClaimBody,
  CreateGrantsBody,
  EstablishmentBilling,
  PageResult,
  PaymentClaim,
  RegisterManualPaymentBody,
  Subscriber,
  SubscriptionGrant,
} from "../types/billing";
import { isWordedBillingError, isWordedPaymentClaimError } from "../utils/billingErrors";
import type { GrantsQuery, PaymentClaimsQuery, PaymentsQuery } from "../utils/billingFilters";

export const BILLING_PAGE_SIZE = 20;

/** A receipt of up to 10 MB on a slow link takes longer than the 10 seconds the client gives other calls. */
export const RECEIPT_UPLOAD_TIMEOUT_MS = 60_000;

const ADMIN = "/subscriptions/admin";

// bigint ids and numeric columns can reach the wire as strings, and a column can be null: `Number(null)` is
// 0, so a null stays null and is never turned into a made-up 0.
const numberOrNull = (value: number | string | null | undefined): number | null => (value === null || value === undefined ? null : Number(value));

const toPayment = (raw: BillingPayment): BillingPayment => ({
  ...raw,
  establishmentId: numberOrNull(raw.establishmentId),
  amount: Number(raw.amount),
  listAmount: numberOrNull(raw.listAmount),
});

const toGrant = (raw: SubscriptionGrant): SubscriptionGrant => ({ ...raw, establishmentId: Number(raw.establishmentId) });

const toClaim = (raw: PaymentClaim): PaymentClaim => ({ ...raw, establishmentId: Number(raw.establishmentId) });

const toBilling = (raw: EstablishmentBilling): EstablishmentBilling => ({
  ...raw,
  establishmentId: Number(raw.establishmentId),
  grants: (raw.grants ?? []).map(toGrant),
  payments: (raw.payments ?? []).map(toPayment),
});

const toPage = <T, R>(raw: PageResult<R>, convert: (item: R) => T): PageResult<T> => ({
  ...raw,
  content: Array.isArray(raw.content) ? raw.content.map(convert) : [],
});

// ---- Payments ----

/** One page of the payments of the whole platform (0-based, newest registered first). */
export const getPaymentsPageService = async (query: PaymentsQuery): Promise<PageResult<BillingPayment>> => {
  const response = await api.get<{ data: ApiData<"/api/v1/subscriptions/admin/payments", "get"> }>(`${ADMIN}/payments`, {
    params: query,
  });
  return toPage(response.data.data, toPayment);
};

/**
 * Registers money received in cash or by transfer. The dialog words the refusals it knows (a provider bills
 * the owner, the plan has no price) so the interceptor does not toast them too. NOT idempotent: registering
 * the same payment twice records it twice.
 */
export const registerPaymentService = async (body: RegisterManualPaymentBody): Promise<BillingPayment> => {
  const response = await api.post<{ data: ApiData<"/api/v1/subscriptions/admin/payments", "post"> }>(`${ADMIN}/payments`, body, {
    skipErrorToast: isWordedBillingError,
  });
  return toPayment(response.data.data);
};

/**
 * Stores (or replaces) the receipt of a manual payment: multipart, one file in the field `receipt`.
 * `silent`: the caller tells the failure itself (the register flow's "payment saved, receipt failed" toast),
 * so the interceptor must not toast it too.
 */
export const uploadReceiptService = async (paymentId: string, file: File, options: { silent?: boolean } = {}): Promise<BillingPayment> => {
  const form = new FormData();
  form.append("receipt", file);
  const response = await api.put<{ data: ApiData<"/api/v1/subscriptions/admin/payments/{paymentId}/receipt", "put"> }>(
    `${ADMIN}/payments/${paymentId}/receipt`,
    form,
    { timeout: RECEIPT_UPLOAD_TIMEOUT_MS, skipErrorToast: options.silent ? true : isWordedBillingError }
  );
  return toPayment(response.data.data);
};

export interface ReceiptFile {
  blob: Blob;
  /** What the content was detected to be (application/pdf, image/jpeg, image/png or image/webp). */
  contentType: string;
}

/**
 * A receipt file (of a payment or of a claim). The route answers the raw file (no JSON envelope) behind the bearer
 * token, so it is read as a Blob through the authenticated client; a plain link could not send the token. The caller
 * words a failure.
 */
const downloadReceipt = async (path: string): Promise<ReceiptFile> => {
  const response = await api.get<Blob>(path, { responseType: "blob", skipErrorToast: true });
  const headerType = response.headers?.["content-type"];
  return { blob: response.data, contentType: typeof headerType === "string" ? headerType.split(";")[0].trim() : response.data.type };
};

/** The receipt file of a manual payment. */
export const getReceiptService = (paymentId: string): Promise<ReceiptFile> => downloadReceipt(`${ADMIN}/payments/${paymentId}/receipt`);

/** Takes a manual payment back. Final: the row and its receipt stay as the trail. */
export const voidPaymentService = async (paymentId: string, reason: string): Promise<BillingPayment> => {
  const response = await api.post<{ data: ApiData<"/api/v1/subscriptions/admin/payments/{paymentId}/void", "post"> }>(
    `${ADMIN}/payments/${paymentId}/void`,
    { reason },
    { skipErrorToast: isWordedBillingError }
  );
  return toPayment(response.data.data);
};

// ---- Grants ----

/** One page of the grants of the whole platform (0-based, newest created first). */
export const getGrantsPageService = async (query: GrantsQuery): Promise<PageResult<SubscriptionGrant>> => {
  const response = await api.get<{ data: ApiData<"/api/v1/subscriptions/admin/grants", "get"> }>(`${ADMIN}/grants`, { params: query });
  return toPage(response.data.data, toGrant);
};

/** One grant per restaurant, all or none. The answer lists them in the order of `establishmentIds`. */
export const createGrantsService = async (body: CreateGrantsBody): Promise<SubscriptionGrant[]> => {
  const response = await api.post<{ data: ApiData<"/api/v1/subscriptions/admin/grants", "post"> }>(`${ADMIN}/grants`, body, {
    skipErrorToast: isWordedBillingError,
  });
  return response.data.data.map(toGrant);
};

/** Takes a grant back from now on. Final: a grant is never edited, a new one is created instead. */
export const revokeGrantService = async (grantId: string, reason: string): Promise<SubscriptionGrant> => {
  const response = await api.post<{ data: ApiData<"/api/v1/subscriptions/admin/grants/{grantId}/revoke", "post"> }>(
    `${ADMIN}/grants/${grantId}/revoke`,
    { reason },
    { skipErrorToast: isWordedBillingError }
  );
  return toGrant(response.data.data);
};

// ---- Payment claims (the receipts of transfers the restaurants send) ----

/**
 * One page of the receipts the restaurants sent (0-based). Order is the server's: PENDING oldest sent first (their 5 days
 * of grace run out first), CONFIRMED, REJECTED and ALL newest first; the panel never re-sorts it. `silent`: the caller
 * only shows something when there is a receipt (the notices of the subscription tab and "Registrar pago"), so a
 * failure must not toast.
 */
export const getPaymentClaimsPageService = async (
  query: PaymentClaimsQuery,
  options: { silent?: boolean } = {}
): Promise<PageResult<PaymentClaim>> => {
  const response = await api.get<{ data: ApiData<"/api/v1/subscriptions/admin/payment-claims", "get"> }>(`${ADMIN}/payment-claims`, {
    params: query,
    ...(options.silent ? { skipErrorToast: true } : {}),
  });
  return toPage(response.data.data, toClaim);
};

/**
 * How many receipts of the whole platform wait for a review: the badge of the sidebar. Polled, so it never toasts:
 * a backend without the route (404) or a session that ended would stack one toast per tick.
 */
export const getPendingPaymentClaimsCountService = async (): Promise<number> => {
  const response = await api.get<{ data: ApiData<"/api/v1/subscriptions/admin/payment-claims/pending-count", "get"> }>(
    `${ADMIN}/payment-claims/pending-count`,
    { skipErrorToast: true }
  );
  return Number(response.data.data.pending) || 0;
};

/** The receipt file a restaurant sent, in any status (a confirmed one is also its payment's). */
export const getPaymentClaimReceiptService = (claimId: string): Promise<ReceiptFile> =>
  downloadReceipt(`${ADMIN}/payment-claims/${claimId}/receipt`);

/**
 * Confirms a receipt: registers the manual payment it stands for, with the body of "Registrar pago" minus the
 * restaurant, and the receipt of the claim as the payment's. One transaction: a 409 of the registration leaves the
 * claim PENDING and records nothing. NOT idempotent on the form, but the claim is: a second confirm answers 409.
 */
export const confirmPaymentClaimService = async (claimId: string, body: ConfirmPaymentClaimBody): Promise<ConfirmedPaymentClaim> => {
  const response = await api.post<{ data: ApiData<"/api/v1/subscriptions/admin/payment-claims/{claimId}/confirm", "post"> }>(
    `${ADMIN}/payment-claims/${claimId}/confirm`,
    body,
    { skipErrorToast: isWordedPaymentClaimError }
  );
  const { claim, payment } = response.data.data;
  return { claim: toClaim(claim), payment: toPayment(payment) };
};

/** Rejects a receipt with a reason the restaurant reads. Nothing is registered; the receipt stays as the trail. */
export const rejectPaymentClaimService = async (claimId: string, reason: string): Promise<PaymentClaim> => {
  const response = await api.post<{ data: ApiData<"/api/v1/subscriptions/admin/payment-claims/{claimId}/reject", "post"> }>(
    `${ADMIN}/payment-claims/${claimId}/reject`,
    { reason },
    { skipErrorToast: isWordedPaymentClaimError }
  );
  return toClaim(response.data.data);
};

// ---- One restaurant ----

/**
 * Where a restaurant stands (GET /subscriptions/admin/establishments/{id}/billing): its entitlement, its live
 * and scheduled grants, its 10 latest manual payments and the quote. The tab words a failure itself.
 */
export const getEstablishmentBillingService = async (establishmentId: number): Promise<EstablishmentBilling> => {
  const response = await api.get<{ data: ApiData<"/api/v1/subscriptions/admin/establishments/{establishmentId}/billing", "get"> }>(
    `${ADMIN}/establishments/${establishmentId}/billing`,
    { skipErrorToast: true }
  );
  return toBilling(response.data.data);
};

// ---- Subscribers ----

/** The backend reads every restaurant (a few queries each), so it gets longer than the 10 seconds of the other calls. */
export const SUBSCRIBERS_TIMEOUT_MS = 30_000;

const toSubscriber = (raw: Subscriber): Subscriber => ({
  ...raw,
  establishmentId: Number(raw.establishmentId),
  amountDue: numberOrNull(raw.amountDue),
  lastPayment: raw.lastPayment ? { ...raw.lastPayment, amount: Number(raw.lastPayment.amount) } : null,
  pendingClaim: raw.pendingClaim === true,
});

/**
 * Every restaurant of the platform with where it stands with its subscription, by id. NOT paged: the state is
 * derived from the dates, so the panel filters, sorts and pages the whole list.
 */
export const getSubscribersService = async (): Promise<Subscriber[]> => {
  const response = await api.get<{ data: ApiData<"/api/v1/subscriptions/admin/subscribers", "get"> }>(`${ADMIN}/subscribers`, {
    timeout: SUBSCRIBERS_TIMEOUT_MS,
  });
  const rows = response.data.data;
  return Array.isArray(rows) ? rows.map(toSubscriber) : [];
};
