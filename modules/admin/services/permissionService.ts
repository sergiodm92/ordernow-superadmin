import api from "@/config/api.axios";
import { ApiData } from "@/types/api";
import { CreatePermissionDTO, PermissionDTO, UpdatePermissionDTO } from "../types/permission";

export const getPermissionsService = async (): Promise<PermissionDTO[]> => {
  const response = await api.get<{ data: ApiData<"/api/v1/permissions", "get"> }>("/permissions");
  return response.data.data;
};

export const createPermissionService = async (data: CreatePermissionDTO): Promise<PermissionDTO> => {
  const response = await api.post<{ data: ApiData<"/api/v1/permissions", "post"> }>("/permissions", data);
  return response.data.data;
};

// PUT /permissions/{id} replaces name and description: both are required.
export const updatePermissionService = async ({ id, name, description }: UpdatePermissionDTO): Promise<PermissionDTO> => {
  const response = await api.put<{ data: ApiData<"/api/v1/permissions/{id}", "put"> }>(`/permissions/${id}`, {
    name,
    description,
  });
  return response.data.data;
};

// The caller words the failure itself (see getPermissionDeleteErrorMessage): the backend's 409
// message is "Data integrity violation", which does not say a role still grants the permission.
export const deletePermissionService = async (id: string): Promise<void> => {
  await api.delete(`/permissions/${id}`, { skipErrorToast: true });
};
