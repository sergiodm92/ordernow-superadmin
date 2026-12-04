import type { ManualPaymentMethod, SubscriptionGrantState, SubscriptionGrantType, SubscriptionPaymentSource, SubscriptionPaymentStatus } from "../types/billing";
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

/** The range is empty when "hasta" is before "desde": the backend would answer an empty list without saying why. */
export const isDateRangeInverted = (from: string, to: string): boolean => {
  const start = parseDateInput(from);
  const end = parseDateInput(to);
  return !!start && !!end && end.getTime() < start.getTime();
};
