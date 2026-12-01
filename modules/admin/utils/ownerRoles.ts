import type { OwnerRole } from "../services/userService";
import type { EstablishmentOverview } from "../types/establishment";
import type { AdminUser } from "../types/user";
import { groupEstablishmentsByOwner } from "./establishmentGroups";

export interface OwnerRoleOption {
  value: OwnerRole;
  /** What the panel calls the role (the backend only knows `ROLE_ADMIN` and `ROLE_MULTI_ADMIN`). */
  label: string;
  /** One line on what the role does. */
  description: string;
}

/** The roles of an owner account, in the order the panel offers them. PUT /users/{id}/admin-role accepts only these. */
export const OWNER_ROLE_OPTIONS: readonly OwnerRoleOption[] = [
  { value: "ROLE_ADMIN", label: "Administrador", description: "Administra su restaurante." },
  {
    value: "ROLE_MULTI_ADMIN",
    label: "Multiadministrador",
    description: "Administra varios restaurantes y usa el panel multirestaurante.",
  },
];

const OWNER_ROLE_NAMES: readonly string[] = OWNER_ROLE_OPTIONS.map((option) => option.value);

export const isOwnerRole = (roleName: string): roleName is OwnerRole => OWNER_ROLE_NAMES.includes(roleName);

/** "Administrador" for `ROLE_ADMIN`; any other role name comes back as it is. */
export const ownerRoleLabel = (roleName: string): string =>
  OWNER_ROLE_OPTIONS.find((option) => option.value === roleName)?.label ?? roleName;

/**
 * An owner account is one whose roles are EXACTLY `ROLE_ADMIN` or EXACTLY `ROLE_MULTI_ADMIN`: the
 * backend answers 400 to anything else (a customer, a super admin, a custom role, several roles).
 */
export const isOwnerOnly = ({ roles }: Pick<AdminUser, "roles">): boolean =>
  roles.length === 1 && isOwnerRole(roles[0].name);

/**
 * How many establishments `ownerId` owns according to the overview (every establishment of the
 * platform, grouped by `owner.id`), or undefined when the overview is not there (loading or failed):
 * the caller must not block anything on a number it does not have.
 */
export const countOwnedEstablishments = (
  overview: readonly EstablishmentOverview[] | undefined,
  ownerId: string
): number | undefined => {
  if (!overview) return undefined;
  return groupEstablishmentsByOwner([...overview]).find((group) => group.key === ownerId)?.establishmentCount ?? 0;
};
