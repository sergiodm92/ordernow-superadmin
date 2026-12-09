import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import {
  confirmPaymentClaimService,
  createGrantsService,
  getEstablishmentBillingService,
  getGrantsPageService,
  getPaymentClaimReceiptService,
  getPaymentClaimsPageService,
  getPaymentsPageService,
  getPendingPaymentClaimsCountService,
  getReceiptService,
  getSubscribersService,
  registerPaymentService,
  rejectPaymentClaimService,
  revokeGrantService,
  uploadReceiptService,
  voidPaymentService,
} from "../services/billingService";
import type { ConfirmPaymentClaimBody } from "../types/billing";
import { toPaymentClaimsQuery, type GrantsQuery, type PaymentClaimsQuery, type PaymentsQuery } from "../utils/billingFilters";

/** Prefix of every billing query: a payment, a receipt or a grant changes more than one screen, so a write refreshes all of it. */
export const BILLING_QUERY_KEY = "admin-billing";

/** One page of the payments of the platform (0-based). The previous page stays on screen while the next loads. */
export const usePaymentsPage = (query: PaymentsQuery) =>
  useQuery({
    queryKey: [BILLING_QUERY_KEY, "payments", query],
    queryFn: () => getPaymentsPageService(query),
    placeholderData: keepPreviousData,
  });

/** One page of the grants of the platform (0-based). */
export const useGrantsPage = (query: GrantsQuery) =>
  useQuery({
    queryKey: [BILLING_QUERY_KEY, "grants", query],
    queryFn: () => getGrantsPageService(query),
    placeholderData: keepPreviousData,
  });

/**
 * Every restaurant with where it stands with its subscription (not paged: the screen filters and pages it). It is
 * read again each time the screen opens, so what a payment registered elsewhere changed is never shown stale.
 */
export const useSubscribers = () =>
  useQuery({
    queryKey: [BILLING_QUERY_KEY, "subscribers"],
    queryFn: getSubscribersService,
    refetchOnMount: "always",
  });

/** Where one restaurant stands: entitlement, grants, latest payments and quote. Only fetches while `enabled`. */
export const useEstablishmentBilling = (establishmentId: number | null, enabled = true) =>
  useQuery({
    queryKey: [BILLING_QUERY_KEY, "establishment", establishmentId],
    queryFn: () => getEstablishmentBillingService(establishmentId as number),
    enabled: enabled && establishmentId !== null,
  });

/**
 * The billing of several restaurants at once (the ones chosen in a dialog), from the same cache as
 * `useEstablishmentBilling`. One that fails or is still loading is simply not in the list.
 */
export const useEstablishmentsBilling = (establishmentIds: readonly number[], enabled = true) =>
  useQueries({
    queries: establishmentIds.map((establishmentId) => ({
      queryKey: [BILLING_QUERY_KEY, "establishment", establishmentId],
      queryFn: () => getEstablishmentBillingService(establishmentId),
      enabled,
    })),
    combine: (results) => results.flatMap((result) => (result.data ? [result.data] : [])),
  });

/**
 * The receipt file of a payment, as a Blob. It is never kept once nobody looks at it (`gcTime: 0`): a receipt
 * is private evidence, and a replaced one must not show the old file.
 */
export const useReceipt = (paymentId: string | null) =>
  useQuery({
    queryKey: [BILLING_QUERY_KEY, "receipt", paymentId],
    queryFn: () => getReceiptService(paymentId as string),
    enabled: paymentId !== null,
    gcTime: 0,
    // Never refetched while it is on screen: the file cannot change under an open dialog, and a replace refreshes everything.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

// ---- Payment claims (the receipts of transfers the restaurants send) ----

/** One page of the receipts the restaurants sent (0-based). The previous page stays on screen while the next loads. */
export const usePaymentClaimsPage = (query: PaymentClaimsQuery) =>
  useQuery({
    queryKey: [BILLING_QUERY_KEY, "claims", query],
    queryFn: () => getPaymentClaimsPageService(query),
    placeholderData: keepPreviousData,
  });

/** How often the sidebar asks how many receipts wait for a review. It also asks when the window gets the focus back. */
export const PENDING_CLAIMS_POLL_MS = 60_000;

/**
 * A failure asking again will not fix: a backend without the route (404) or a session the backend refuses (401, 403).
 * The badge then stops asking and simply is not drawn.
 */
const isLastingFailure = (error: unknown): boolean => {
  const status = getApiErrorStatus(error);
  return status === 401 || status === 403 || status === 404;
};

/**
 * How many receipts of the whole platform wait for a review (the sidebar badge and the "Pendientes (N)" filter).
 * Every minute and on window focus, never in a hidden tab; any billing write refreshes it too (same key prefix).
 */
export const usePendingPaymentClaimsCount = () =>
  useQuery({
    queryKey: [BILLING_QUERY_KEY, "claims", "pending-count"],
    queryFn: getPendingPaymentClaimsCountService,
    refetchInterval: (query) => (isLastingFailure(query.state.error) ? false : PENDING_CLAIMS_POLL_MS),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: (query) => !isLastingFailure(query.state.error),
  });

/**
 * The receipt of ONE restaurant that waits for a review, or null (there is at most one PENDING per restaurant). Silent:
 * the subscription tab and "Registrar pago" only say something when there is one, so a failure shows nothing.
 * Only fetches while `enabled` and with a restaurant.
 */
export const useEstablishmentPendingClaim = (establishmentId: number | null, enabled = true) =>
  useQuery({
    queryKey: [BILLING_QUERY_KEY, "claims", "establishment", establishmentId],
    queryFn: () =>
      getPaymentClaimsPageService(toPaymentClaimsQuery({ status: "PENDING", establishmentId: establishmentId as number }, 0, 1), {
        silent: true,
      }),
    enabled: enabled && establishmentId !== null,
    select: (page) => page.content[0] ?? null,
  });

/** The receipt file a restaurant sent. Kept like a payment's (`useReceipt`): never once nobody looks at it. */
export const usePaymentClaimReceipt = (claimId: string | null) =>
  useQuery({
    queryKey: [BILLING_QUERY_KEY, "claim-receipt", claimId],
    queryFn: () => getPaymentClaimReceiptService(claimId as string),
    enabled: claimId !== null,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

/**
 * Refreshes every billing list, on success AND on failure. A 409 (the grant already ended, the payment was already
 * voided by another admin) means the screen was showing a row that is no longer true: the dialog closes on the real one.
 */
export const useRefreshBilling = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [BILLING_QUERY_KEY] });
};

export const useRegisterPayment = () => {
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: registerPaymentService,
    // The payment exists as soon as this resolves, even when the receipt that follows fails: refresh now.
    onSettled: refresh,
  });
};

export const useUploadReceipt = () => {
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: ({ paymentId, file, silent }: { paymentId: string; file: File; silent?: boolean }) =>
      uploadReceiptService(paymentId, file, { silent }),
    onSettled: refresh,
  });
};

export const useVoidPayment = () => {
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: string; reason: string }) => voidPaymentService(paymentId, reason),
    onSettled: refresh,
  });
};

export const useCreateGrants = () => {
  const refresh = useRefreshBilling();
  return useMutation({ mutationFn: createGrantsService, onSettled: refresh });
};

export const useRevokeGrant = () => {
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: ({ grantId, reason }: { grantId: string; reason: string }) => revokeGrantService(grantId, reason),
    onSettled: refresh,
  });
};

/**
 * Confirms a receipt (registers its payment). Refreshes everything after: the queue and its counter, the payments,
 * and the billing of the restaurant, which a LOCKED one leaves.
 */
export const useConfirmPaymentClaim = () => {
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: ({ claimId, body }: { claimId: string; body: ConfirmPaymentClaimBody }) => confirmPaymentClaimService(claimId, body),
    onSettled: refresh,
  });
};

export const useRejectPaymentClaim = () => {
  const refresh = useRefreshBilling();
  return useMutation({
    mutationFn: ({ claimId, reason }: { claimId: string; reason: string }) => rejectPaymentClaimService(claimId, reason),
    onSettled: refresh,
  });
};
