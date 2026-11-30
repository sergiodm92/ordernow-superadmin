import type { AdminUser } from "@/modules/admin/types/user";
import { roleNamed } from "./auth";

/** A user as GET /users/all returns it (UserResponseDto). */
export const makeAdminUser = (overrides: Partial<AdminUser> = {}): AdminUser => ({
  id: "3f1c9b2e-8a4d-4c1e-9f2a-6b7d8e9f0a1b",
  email: "ana@example.com",
  firstName: "Ana",
  lastName: "García",
  imageUrl: null,
  phoneNumber: "+54 11 5555-1234",
  isEmailVerified: true,
  lastLogin: null,
  accountLocked: false,
  is2faEnabled: false,
  accountEnabled: true,
  sessionTimeoutMinutes: null,
  lastPasswordChangeAt: null,
  roles: [{ ...roleNamed("ROLE_ADMIN"), id: "role-admin" }],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});
