import api from "@/config/api.axios";
import type { ApiData } from "@/types/api";
import type {
  BillingTerms,
  ContactInfo,
  CreatePricingFeaturePayload,
  DeletedPricingFeature,
  PricingFeature,
  UpdateBillingTermsPayload,
  UpdateContactInfoPayload,
  UpdatePricingFeaturePayload,
} from "../types/platformSettings";

// The reads are public in the backend and are explained by the screen (an error with "Reintentar"), so they
// skip the interceptor's toast; a failed save is toasted by the interceptor with the backend's message.

export const getContactInfoService = async (): Promise<ContactInfo> => {
  const response = await api.get<{ data: ApiData<"/api/v1/platform-settings/contact", "get"> }>(
    "/platform-settings/contact",
    { skipErrorToast: true }
  );
  return response.data.data;
};

export const updateContactInfoService = async (payload: UpdateContactInfoPayload): Promise<ContactInfo> => {
  const response = await api.put<{ data: ApiData<"/api/v1/platform-settings/contact", "put"> }>(
    "/platform-settings/contact",
    payload
  );
  return response.data.data;
};

export const getBillingTermsService = async (): Promise<BillingTerms> => {
  const response = await api.get<{ data: ApiData<"/api/v1/platform-settings/billing-terms", "get"> }>(
    "/platform-settings/billing-terms",
    { skipErrorToast: true }
  );
  return response.data.data;
};

export const updateBillingTermsService = async (payload: UpdateBillingTermsPayload): Promise<BillingTerms> => {
  const response = await api.put<{ data: ApiData<"/api/v1/platform-settings/billing-terms", "put"> }>(
    "/platform-settings/billing-terms",
    payload
  );
  return response.data.data;
};

// The catalog of what a plan can list on the pricing page. Same rules as above: the read is public and explained
// by the screen, a failed write is toasted by the interceptor. The code is part of the URL: it is encoded even
// though the backend only generates capitals, digits and underscores.

export const getPricingFeaturesService = async (): Promise<PricingFeature[]> => {
  const response = await api.get<{ data: ApiData<"/api/v1/platform-settings/pricing-features", "get"> }>(
    "/platform-settings/pricing-features",
    { skipErrorToast: true }
  );
  return response.data.data;
};

export const createPricingFeatureService = async (payload: CreatePricingFeaturePayload): Promise<PricingFeature> => {
  const response = await api.post<{ data: ApiData<"/api/v1/platform-settings/pricing-features", "post"> }>(
    "/platform-settings/pricing-features",
    payload
  );
  return response.data.data;
};

export const updatePricingFeatureService = async (
  code: string,
  payload: UpdatePricingFeaturePayload
): Promise<PricingFeature> => {
  const response = await api.put<{ data: ApiData<"/api/v1/platform-settings/pricing-features/{code}", "put"> }>(
    `/platform-settings/pricing-features/${encodeURIComponent(code)}`,
    payload
  );
  return response.data.data;
};

/** `codes` is the WHOLE catalog in its new order (the backend answers 400 if one is missing or repeated). */
export const reorderPricingFeaturesService = async (codes: string[]): Promise<PricingFeature[]> => {
  const response = await api.post<{ data: ApiData<"/api/v1/platform-settings/pricing-features/reorder", "post"> }>(
    "/platform-settings/pricing-features/reorder",
    { codes }
  );
  return response.data.data;
};

/** Deleting also takes the code off every plan that listed it, so the caller must read the plans again. */
export const deletePricingFeatureService = async (code: string): Promise<DeletedPricingFeature> => {
  const response = await api.delete<{ data: ApiData<"/api/v1/platform-settings/pricing-features/{code}", "delete"> }>(
    `/platform-settings/pricing-features/${encodeURIComponent(code)}`
  );
  return response.data.data;
};
