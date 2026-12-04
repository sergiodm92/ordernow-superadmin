import api from "@/config/api.axios";
import type { FiscalModuleStatus, SetFiscalModuleDto } from "../types/fiscalModule";

const modulePath = (establishmentId: number) => `/fiscal/admin/establishments/${establishmentId}/module`;

// Both calls opt out of the global error toast: the dialog explains every failure itself.

export const getFiscalModule = async (establishmentId: number): Promise<FiscalModuleStatus> => {
  const response = await api.get<{ data: FiscalModuleStatus }>(modulePath(establishmentId), {
    skipErrorToast: true,
  });
  return response.data.data;
};

export const setFiscalModule = async (establishmentId: number, enabled: boolean): Promise<FiscalModuleStatus> => {
  const body: SetFiscalModuleDto = { enabled };
  const response = await api.put<{ data: FiscalModuleStatus }>(modulePath(establishmentId), body, {
    skipErrorToast: true,
  });
  return response.data.data;
};
