import type { IUser } from "@/modules/auth/types/user";
import type { Role } from "@/modules/admin/types/role";

export const roleNamed = (name: string) => ({ id: name, name }) as unknown as Role;

export const SUPER_ADMIN_ROLES = [roleNamed("ROLE_SUPER_ADMIN")];

export const makeUser = (overrides: Partial<IUser> = {}): IUser => ({
  id: "user-1",
  email: "root@ordernow.com",
  firstName: "Sergio",
  lastName: "Root",
  roles: SUPER_ADMIN_ROLES,
  createdAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});
