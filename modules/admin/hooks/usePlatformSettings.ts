import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createPricingFeatureService,
  deletePricingFeatureService,
  getBillingTermsService,
  getContactInfoService,
  getPricingFeaturesService,
  reorderPricingFeaturesService,
  updateBillingTermsService,
  updateContactInfoService,
  updatePricingFeatureService,
} from "../services/platformSettingsService";
import type {
  CreatePricingFeaturePayload,
  UpdateBillingTermsPayload,
  UpdateContactInfoPayload,
  UpdatePricingFeaturePayload,
} from "../types/platformSettings";
import { PLANS_QUERY_KEY } from "./usePlans";

export const CONTACT_INFO_QUERY_KEY = ["platform-settings", "contact"] as const;
export const BILLING_TERMS_QUERY_KEY = ["platform-settings", "billing-terms"] as const;
export const PRICING_FEATURES_QUERY_KEY = ["platform-settings", "pricing-features"] as const;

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

/** What a plan can list on the pricing page, in the order the page reads it. */
export const usePricingFeatures = () =>
  useQuery({ queryKey: PRICING_FEATURES_QUERY_KEY, queryFn: getPricingFeaturesService });

// The catalog writes only touch the catalog query (a plan lists CODES, and the code never changes, so a rename
// or a new line does not change any plan). A failed write is toasted by the interceptor; the ones that name an
// existing feature also read the catalog again, because the answer (404 / 400) means the screen was out of date.

export const useCreatePricingFeature = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreatePricingFeaturePayload) => createPricingFeatureService(payload),
    // Returning the refetch keeps the mutation pending until the list has the new line (no double "Agregar").
    onSuccess: () => {
      toast.success("Función agregada");
      return queryClient.invalidateQueries({ queryKey: PRICING_FEATURES_QUERY_KEY });
    },
  });
};

export const useUpdatePricingFeature = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, payload }: { code: string; payload: UpdatePricingFeaturePayload }) =>
      updatePricingFeatureService(code, payload),
    onSuccess: () => {
      toast.success("Función guardada");
      return queryClient.invalidateQueries({ queryKey: PRICING_FEATURES_QUERY_KEY });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: PRICING_FEATURES_QUERY_KEY });
    },
  });
};

/** The backend answers the whole catalog in its new order, so it goes straight into the cache (no success toast: the list moves). */
export const useReorderPricingFeatures = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (codes: string[]) => reorderPricingFeaturesService(codes),
    onSuccess: (catalog) => {
      queryClient.setQueryData(PRICING_FEATURES_QUERY_KEY, catalog);
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: PRICING_FEATURES_QUERY_KEY });
    },
  });
};

/** Deleting also takes the code off every plan that listed it, so the plans are read again too. */
export const useDeletePricingFeature = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => deletePricingFeatureService(code),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PRICING_FEATURES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY });
      toast.success("Función eliminada");
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: PRICING_FEATURES_QUERY_KEY });
    },
  });
};
