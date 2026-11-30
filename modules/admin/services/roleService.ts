import api from "@/config/api.axios";
import { ApiData } from "@/types/api";
import { CreateRoleDto, Role, UpdateRoleDto } from "../types/role";

export const getRolesService = async (): Promise<Role[]> => {
  const response = await api.get<{ data: ApiData<"/api/v1/roles", "get"> }>("/roles");
  return response.data.data;
};

export const createRoleService = async (data: CreateRoleDto): Promise<Role> => {
  const response = await api.post<{ data: ApiData<"/api/v1/roles", "post"> }>("/roles", data);
  return response.data.data;
};

export const updateRoleService = async ({ id, name, description, permissionIds }: UpdateRoleDto): Promise<Role> => {
  // Only these three: the backend answers 400 to any other key (level and isDefault cannot be
  // changed), even if a caller passes them along.
  const response = await api.put<{ data: ApiData<"/api/v1/roles/{id}", "put"> }>(`/roles/${id}`, {
    name,
    description,
    permissionIds,
  });
  return response.data.data;
};

// The caller words the failure itself (see getRoleDeleteErrorMessage): the backend's 409 message is
// "Data integrity violation", which does not say the role must lose its permissions first.
export const deleteRoleService = async (id: string): Promise<void> => {
  await api.delete(`/roles/${id}`, { skipErrorToast: true });
};
