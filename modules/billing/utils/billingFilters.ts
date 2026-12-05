import type {
  ManualPaymentMethod,
  PaymentClaimStatus,
  SubscriptionGrantState,
  SubscriptionGrantType,
  SubscriptionPaymentSource,
  SubscriptionPaymentStatus,
} from "../types/billing";
import { parseDateInput } from "./billingDates";

// What the filter bars hold, and the query the list endpoints take. The selects use "" for "all".

export interface PaymentsFilters {
  /** null = every restaurant. */
  establishmentId: number | null;
  /** "" = every owner. */
  ownerId: string;
  source: "" | SubscriptionPaymentSource;
  status: "" | SubscriptionPaymentStatus;
  method: "" | ManualPaymentMethod;
  /** "YYYY-MM-DD", first day included. "" = no lower bound. */
  from: string;
  /** "YYYY-MM-DD", last day included. "" = no upper bound. */
  to: string;
}

export const EMPTY_PAYMENTS_FILTERS: PaymentsFilters = {
  establishmentId: null,
  ownerId: "",
  source: "",
  status: "",
  method: "",
  from: "",
  to: "",
};

export interface GrantsFilters {
  establishmentId: number | null;
  ownerId: string;
  type: "" | SubscriptionGrantType;
  state: "" | SubscriptionGrantState;
}

export const EMPTY_GRANTS_FILTERS: GrantsFilters = { establishmentId: null, ownerId: "", type: "", state: "" };

export const hasActivePaymentsFilters = (filters: PaymentsFilters): boolean =>
  JSON.stringify(filters) !== JSON.stringify(EMPTY_PAYMENTS_FILTERS);

export const hasActiveGrantsFilters = (filters: GrantsFilters): boolean => JSON.stringify(filters) !== JSON.stringify(EMPTY_GRANTS_FILTERS);

/** The query of GET /subscriptions/admin/payments. Only what is set: an empty filter is left out of the URL. */
export interface PaymentsQuery {
  /** 0-based. */
  page: number;
  size: number;
  establishmentId?: number;
  ownerId?: string;
  source?: SubscriptionPaymentSource;
  status?: SubscriptionPaymentStatus;
  method?: ManualPaymentMethod;
  /** ISO instant with a time zone, included. */
  from?: string;
  /** ISO instant with a time zone, excluded. */
  to?: string;
}

export interface GrantsQuery {
  page: number;
  size: number;
  establishmentId?: number;
  ownerId?: string;
  type?: SubscriptionGrantType;
  state?: SubscriptionGrantState;
}

/** The start of the day `YYYY-MM-DD` as an ISO instant, or undefined when it is empty or not a day. */
const startOfDayIso = (text: string): string | undefined => parseDateInput(text)?.toISOString();

/** The start of the day AFTER `YYYY-MM-DD`: the backend's `to` is excluded, and the admin's "hasta" day is included. */
const startOfNextDayIso = (text: string): string | undefined => {
  const day = parseDateInput(text);
  return day ? new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).toISOString() : undefined;
};

export const toPaymentsQuery = (filters: PaymentsFilters, page: number, size: number): PaymentsQuery => {
  const query: PaymentsQuery = { page, size };
  if (filters.establishmentId !== null) query.establishmentId = filters.establishmentId;
  if (filters.ownerId) query.ownerId = filters.ownerId;
  if (filters.source) query.source = filters.source;
  if (filters.status) query.status = filters.status;
  if (filters.method) query.method = filters.method;
  const from = startOfDayIso(filters.from);
  if (from) query.from = from;
  const to = startOfNextDayIso(filters.to);
  if (to) query.to = to;
  return query;
};

export const toGrantsQuery = (filters: GrantsFilters, page: number, size: number): GrantsQuery => {
  const query: GrantsQuery = { page, size };
  if (filters.establishmentId !== null) query.establishmentId = filters.establishmentId;
  if (filters.ownerId) query.ownerId = filters.ownerId;
  if (filters.type) query.type = filters.type;
  if (filters.state) query.state = filters.state;
  return query;
};

// ---- Payment claims ----

/** The status filter of the receipts: one status, or ALL. The backend's default (and the page's) is PENDING, the queue to review. */
export type PaymentClaimsStatusFilter = PaymentClaimStatus | "ALL";

export interface PaymentClaimsFilters {
  status: PaymentClaimsStatusFilter;
  /** null = every restaurant. */
  establishmentId: number | null;
}

export const DEFAULT_PAYMENT_CLAIMS_FILTERS: PaymentClaimsFilters = { status: "PENDING", establishmentId: null };

/** Anything but the default queue (PENDING of every restaurant) counts as filtered. */
export const hasActivePaymentClaimsFilters = (filters: PaymentClaimsFilters): boolean =>
  filters.status !== DEFAULT_PAYMENT_CLAIMS_FILTERS.status || filters.establishmentId !== null;

/** The query of GET /subscriptions/admin/payment-claims. `status` is always sent, so the URL says what the list holds. */
export interface PaymentClaimsQuery {
  /** 0-based. */
  page: number;
  size: number;
  status: PaymentClaimsStatusFilter;
  establishmentId?: number;
}

export const toPaymentClaimsQuery = (filters: PaymentClaimsFilters, page: number, size: number): PaymentClaimsQuery => {
  const query: PaymentClaimsQuery = { page, size, status: filters.status };
  if (filters.establishmentId !== null) query.establishmentId = filters.establishmentId;
  return query;
};

/** The page of the receipts the restaurants send (the "Comprobantes" item of the sidebar). */
export const PAYMENT_CLAIMS_PATH = "/dashboard/payment-claims";

/** The query parameter that opens that page filtered by one restaurant (the same name the chat uses). */
export const PAYMENT_CLAIMS_RESTAURANT_PARAM = "restaurante";

/** "/dashboard/payment-claims?restaurante=12": the queue of one restaurant (its PENDING receipt, if it has one). */
export const paymentClaimsPath = (establishmentId?: number | null): string =>
  establishmentId == null ? PAYMENT_CLAIMS_PATH : `${PAYMENT_CLAIMS_PATH}?${PAYMENT_CLAIMS_RESTAURANT_PARAM}=${establishmentId}`;

/** The range is empty when "hasta" is before "desde": the backend would answer an empty list without saying why. */
export const isDateRangeInverted = (from: string, to: string): boolean => {
  const start = parseDateInput(from);
  const end = parseDateInput(to);
  return !!start && !!end && end.getTime() < start.getTime();
};
