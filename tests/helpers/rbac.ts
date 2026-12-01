import { AxiosError } from "axios";
import type { PermissionDTO } from "@/modules/admin/types/permission";
import type { Role } from "@/modules/admin/types/role";

/** A permission as GET /permissions returns it (PermissionResponseDto). */
export const makePermission = (overrides: Partial<PermissionDTO> = {}): PermissionDTO => ({
  id: "perm-user-read",
  name: "user:read",
  description: "Read users",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

/** A role as GET /roles returns it (RoleResponseDto). */
export const makeRole = (overrides: Partial<Role> = {}): Role => ({
  id: "role-host",
  name: "ROLE_HOST",
  description: "Greets guests and assigns tables",
  isDefault: false,
  level: 7,
  permissions: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

/** The error axios rejects with when the backend answers `status` with the standard error body. */
export const makeAxiosError = (status: number, message: string): AxiosError =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "Error",
    headers: {},
    config: {} as never,
    data: { code: String(status), message },
  });

/** Like `makeAxiosError`, for the coded errors that also carry a machine `code` and a `context` (e.g. the 409 of the owner role change). */
export const makeCodedAxiosError = (status: number, code: string, message: string, context?: Record<string, unknown>): AxiosError =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "Error",
    headers: {},
    config: {} as never,
    data: { code, message, ...(context ? { context } : {}) },
  });
