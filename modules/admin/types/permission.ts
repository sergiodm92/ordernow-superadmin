import { Schemas } from "@/types/api";

export type PermissionDTO = Schemas["PermissionResponseDto"];
export type CreatePermissionDTO = Schemas["CreatePermissionDto"];

/** PUT /permissions/{id} replaces both fields (the id goes in the URL). */
export type UpdatePermissionDTO = Schemas["UpdatePermissionDto"] & { id: string };
