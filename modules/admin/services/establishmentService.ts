import api from "@/config/api.axios";
import { ApiData } from "@/types/api";
import {
  CreateEstablishmentDto,
  EstablishmentOverview,
  EstablishmentPlatformDetail,
  EstablishmentOverviewWithMembers,
  IEstablishment,
  UpdateEstablishmentDto,
} from "../types/establishment";
import { isEstablishmentLimitError } from "../utils/establishmentOwnerLimit";

// Establishment.id is a Postgres bigint, which the backend serializes as a string.
const toEstablishment = (raw: IEstablishment): IEstablishment => ({
  ...raw,
  id: Number(raw.id),
});

const toEstablishmentDetail = (raw: EstablishmentPlatformDetail["establishment"]): EstablishmentPlatformDetail["establishment"] => ({
  ...raw,
  id: Number(raw.id),
});

export const getEstablishmentsService = async (): Promise<IEstablishment[]> => {
  const response = await api.get<{ data: ApiData<"/api/v1/establishments", "get"> }>("/establishments");
  return response.data.data.map(toEstablishment);
};

export const getEstablishmentService = async (id: number): Promise<IEstablishment> => {
  const response = await api.get<{ data: ApiData<"/api/v1/establishments/{id}", "get"> }>(`/establishments/${id}`);
  return toEstablishment(response.data.data);
};

/**
 * Every establishment of the platform with its owner and usage counts (super admin only). Not paged:
 * the backend caps it at 1000 and the panel groups it by owner client-side. The ids and counts already
 * arrive as numbers (the backend coerces its bigints), so nothing is converted here.
 */
export const getEstablishmentsOverviewService = async (): Promise<EstablishmentOverview[]> => {
  const response = await api.get<{ data: ApiData<"/api/v1/establishments/overview", "get"> }>(
    "/establishments/overview"
  );
  return response.data.data;
};

/**
 * The overview plus `members` on every establishment (GET /establishments/overview?includeMembers=true,
 * super admin only): its owner first, then its active staff. An owner of several establishments is a
 * member of each of them. Kept apart from the plain overview so the establishments page never downloads
 * the members. An item that came without `members` (an older backend) is read as having none.
 */
export const getEstablishmentsOverviewWithMembersService = async (): Promise<EstablishmentOverviewWithMembers[]> => {
  const response = await api.get<{ data: ApiData<"/api/v1/establishments/overview", "get"> }>(
    "/establishments/overview",
    { params: { includeMembers: true } }
  );
  return response.data.data.map((establishment) => ({ ...establishment, members: establishment.members ?? [] }));
};

/**
 * Everything the detail page of ONE establishment shows (GET /establishments/{id}/platform-detail, super
 * admin only): the establishment, its owner, members, counts, plan, settings, payments and activity. A
 * block other than `establishment`, `owner` and `members` comes `null` when its source failed. The page
 * words a 404 (the establishment is gone) and every other failure itself, so the interceptor does not toast.
 */
export const getEstablishmentPlatformDetailService = async (id: number): Promise<EstablishmentPlatformDetail> => {
  const response = await api.get<{ data: ApiData<"/api/v1/establishments/{id}/platform-detail", "get"> }>(
    `/establishments/${id}/platform-detail`,
    { skipErrorToast: true }
  );
  const detail = response.data.data;
  return {
    ...detail,
    establishment: toEstablishmentDetail(detail.establishment),
    members: detail.members ?? [],
    warnings: detail.warnings ?? [],
  };
};

// The 409 ESTABLISHMENT_LIMIT_REQUIRES_MULTI_ADMIN (the owner is a ROLE_ADMIN that already has one) is
// explained inline by the create dialog, so the interceptor does not toast it too. Every other failure
// keeps the interceptor's toast.
export const createEstablishmentService = async (data: CreateEstablishmentDto): Promise<IEstablishment> => {
  const response = await api.post<{ data: ApiData<"/api/v1/establishments", "post"> }>("/establishments", data, {
    skipErrorToast: isEstablishmentLimitError,
  });
  return toEstablishment(response.data.data);
};

export const updateEstablishmentService = async (id: number, data: UpdateEstablishmentDto): Promise<IEstablishment> => {
  const response = await api.put<{ data: ApiData<"/api/v1/establishments/{id}", "put"> }>(
    `/establishments/${id}`,
    data
  );
  return toEstablishment(response.data.data);
};

// The caller words the failure itself: the backend's 409 ESTABLISHMENT_HAS_HISTORY message is in
// English and lists counts, so the interceptor's own toast is skipped.
export const deleteEstablishmentService = async (id: number): Promise<void> => {
  await api.delete(`/establishments/${id}`, { skipErrorToast: true });
};
