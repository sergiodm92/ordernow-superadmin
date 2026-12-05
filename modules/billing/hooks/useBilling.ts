import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createGrantsService,
  getEstablishmentBillingService,
  getGrantsPageService,
  getPaymentsPageService,
  getReceiptService,
  registerPaymentService,
  revokeGrantService,
  uploadReceiptService,
  voidPaymentService,
} from "../services/billingService";
import type { GrantsQuery, PaymentsQuery } from "../utils/billingFilters";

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

/**
 * Refreshes every billing list, on success AND on failure. A 409 (the grant already ended, the payment was already
 * voided by another admin) means the screen was showing a row that is no longer true: the dialog closes on the real one.
 */
const useRefreshBilling = () => {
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
