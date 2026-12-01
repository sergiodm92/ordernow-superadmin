import type { AdminUser } from "../types/user";
import { getApiErrorCode, getApiErrorContext, getApiErrorStatus } from "./apiError";

/**
 * `code` of the 409 of POST /establishments: the owner chosen for the new establishment holds
 * `ROLE_ADMIN` (not `ROLE_MULTI_ADMIN`) and already owns one, and a `ROLE_ADMIN` owner may have only one.
 */
export const ESTABLISHMENT_LIMIT_CODE = "ESTABLISHMENT_LIMIT_REQUIRES_MULTI_ADMIN";

const HTTP_CONFLICT = 409;

export const isEstablishmentLimitError = (error: unknown): boolean =>
  getApiErrorStatus(error) === HTTP_CONFLICT && getApiErrorCode(error) === ESTABLISHMENT_LIMIT_CODE;

/** How many establishments the refused owner has (`context.ownedEstablishments`), when the backend said. */
export const getEstablishmentLimitOwned = (error: unknown): number | undefined => {
  const owned = getApiErrorContext(error)?.ownedEstablishments;
  return typeof owned === "number" && Number.isInteger(owned) && owned > 0 ? owned : undefined;
};

/**
 * Whether the account is capped at one establishment as far as the panel can tell: its roles are
 * EXACTLY `ROLE_ADMIN`. (The backend also caps other non-multi-admin owners; the panel only warns ahead
 * of time about the one case whose fix, the role change on the users page, is available to it.)
 */
export const isLimitedToOneEstablishment = ({ roles }: Pick<AdminUser, "roles">): boolean =>
  roles.length === 1 && roles[0].name === "ROLE_ADMIN";

/** The admin-facing explanation of the limit and the way out. `owned` is unknown when the backend did not say. */
export const establishmentLimitMessage = (owned?: number): string => {
  const has = owned !== undefined && owned > 0 ? `${owned} ${owned === 1 ? "establecimiento" : "establecimientos"}` : "un establecimiento";
  return `Este dueño ya tiene ${has} y su rol es Administrador, que solo puede tener uno. Primero cámbialo a Multiadministrador desde Usuarios y vuelve a crear este.`;
};
