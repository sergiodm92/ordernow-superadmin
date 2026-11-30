import { Schemas } from "@/types/api";

export type Permission = Schemas["PermissionResponseDto"];
export type Role = Schemas["RoleResponseDto"];

/** POST /roles body. `level` and `isDefault` are set here and never change afterwards. */
export type CreateRoleDto = Schemas["CreateRoleDto"];

/**
 * PUT /roles/{id} body, plus the id that goes in the URL. The backend answers 400 to `level` and
 * `isDefault` (they cannot be changed), and `permissionIds` REPLACES the role's permissions.
 */
export type UpdateRoleDto = Schemas["UpdateRoleDto"] & { id: string };
