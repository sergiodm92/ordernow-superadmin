import type { StaffRole } from "../services/userService";
import type { AdminUser } from "../types/user";
import { isOwnerOnly } from "./ownerRoles";

export interface StaffRoleOption {
  value: StaffRole;
  /** What the panel calls the role (the backend only knows `ROLE_WAITER` and the like). */
  label: string;
  /** One line on what the role does. */
  description: string;
}

/** The roles of the workplace staff, in the order the panel offers them. PUT /users/{id}/staff accepts only these. */
export const STAFF_ROLE_OPTIONS: readonly StaffRoleOption[] = [
  { value: "ROLE_WAITER", label: "Mozo", description: "Atiende las mesas del salón y toma los pedidos." },
  { value: "ROLE_CASHIER", label: "Cajero", description: "Cobra las cuentas y se encarga de la caja." },
  { value: "ROLE_TICKET_HANDLER", label: "Cocina", description: "Prepara los pedidos que llegan a su sector." },
  { value: "ROLE_DELIVERY", label: "Repartidor", description: "Entrega los pedidos a domicilio." },
];

const STAFF_ROLE_NAMES: readonly string[] = STAFF_ROLE_OPTIONS.map((option) => option.value);

export const isStaffRole = (roleName: string): roleName is StaffRole => STAFF_ROLE_NAMES.includes(roleName);

/** "Mozo" for `ROLE_WAITER`; any other role name comes back as it is. */
export const staffRoleLabel = (roleName: string): string =>
  STAFF_ROLE_OPTIONS.find((option) => option.value === roleName)?.label ?? roleName;

type WithRoles = Pick<AdminUser, "roles">;

/**
 * An account whose roles are all staff roles changes role through PUT /users/{id}/staff (the backend
 * answers 400 to any other). Owners have their own endpoint (see `isOwnerOnly`).
 */
export const isStaffOnly = ({ roles }: WithRoles): boolean => roles.length > 0 && roles.every((role) => isStaffRole(role.name));

const SELF_REASON = "No puedes cambiar tu propio rol";
const SUPER_ADMIN_REASON = "El rol de un superadministrador no se puede cambiar desde el panel";
const NOT_EDITABLE_REASON = "El rol de esta cuenta no se puede cambiar desde el panel";

/**
 * Why the role of `user` cannot be changed from the panel, in words for the admin, or null when it can:
 * staff accounts and owner accounts (`ROLE_ADMIN` or `ROLE_MULTI_ADMIN` alone) can. Customers, super
 * admins, custom roles and mixed roles cannot, through any endpoint. The own account is checked first:
 * the backend refuses it for everyone ("You cannot change your own role").
 */
export const roleChangeBlockedReason = (user: Pick<AdminUser, "id" | "roles">, currentUserId?: string | null): string | null => {
  if (currentUserId && user.id === currentUserId) return SELF_REASON;
  if (isStaffOnly(user) || isOwnerOnly(user)) return null;
  if (user.roles.some((role) => role.name === "ROLE_SUPER_ADMIN")) return SUPER_ADMIN_REASON;
  return NOT_EDITABLE_REASON;
};
