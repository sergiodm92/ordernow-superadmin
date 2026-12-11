import api from "@/config/api.axios";
import type { ApiData } from "@/types/api";
import type {
  BillingTerms,
  ContactInfo,
  UpdateBillingTermsPayload,
  UpdateContactInfoPayload,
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
