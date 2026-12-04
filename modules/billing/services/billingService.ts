import api from "@/config/api.axios";
import type { ApiData } from "@/types/api";
import type {
  BillingPayment,
  CreateGrantsBody,
  EstablishmentBilling,
  PageResult,
  RegisterManualPaymentBody,
  SubscriptionGrant,
} from "../types/billing";
import { isWordedBillingError } from "../utils/billingErrors";
import type { GrantsQuery, PaymentsQuery } from "../utils/billingFilters";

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
 * The receipt file. The route answers the raw file (no JSON envelope) behind the bearer token, so it is read as
 * a Blob through the authenticated client; a plain link could not send the token. The caller words a failure.
 */
export const getReceiptService = async (paymentId: string): Promise<ReceiptFile> => {
  const response = await api.get<Blob>(`${ADMIN}/payments/${paymentId}/receipt`, { responseType: "blob", skipErrorToast: true });
  const headerType = response.headers?.["content-type"];
  return { blob: response.data, contentType: typeof headerType === "string" ? headerType.split(";")[0].trim() : response.data.type };
};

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
