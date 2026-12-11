import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  getBillingTermsService,
  getContactInfoService,
  updateBillingTermsService,
  updateContactInfoService,
} from "../services/platformSettingsService";
import type { UpdateBillingTermsPayload, UpdateContactInfoPayload } from "../types/platformSettings";

export const CONTACT_INFO_QUERY_KEY = ["platform-settings", "contact"] as const;
export const BILLING_TERMS_QUERY_KEY = ["platform-settings", "billing-terms"] as const;

/** How OrderNow can be reached, as the backend stores it. */
export const useContactInfo = () =>
  useQuery({ queryKey: CONTACT_INFO_QUERY_KEY, queryFn: getContactInfoService });

// A failed save is toasted by the axios interceptor with the backend's message; only the success is toasted here.
// The backend answers the saved data, so it goes straight into the cache (no second request).
export const useUpdateContactInfo = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateContactInfoPayload) => updateContactInfoService(payload),
    onSuccess: (saved) => {
      queryClient.setQueryData(CONTACT_INFO_QUERY_KEY, saved);
      toast.success("Datos de contacto guardados");
    },
  });
};

/** The discount for paying several months at once, as the backend stores it. */
export const useBillingTerms = () =>
  useQuery({ queryKey: BILLING_TERMS_QUERY_KEY, queryFn: getBillingTermsService });

export const useUpdateBillingTerms = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateBillingTermsPayload) => updateBillingTermsService(payload),
    onSuccess: (saved) => {
      queryClient.setQueryData(BILLING_TERMS_QUERY_KEY, saved);
      toast.success("Descuentos guardados");
    },
  });
};
