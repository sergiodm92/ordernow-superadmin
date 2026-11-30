/** Name of the only role that may use this panel (the backend prefixes every role with `ROLE_`). */
export const SUPER_ADMIN_ROLE = "ROLE_SUPER_ADMIN";

type RoleLike = { name?: string | null };

/**
 * The single "is this a superadmin?" check: login, `useRequireAuth`, the auth store and
 * `middleware.ts` all go through it so they cannot disagree. Pure and dependency-free
 * because the middleware runs on the edge runtime.
 */
export const hasSuperAdminRole = (roles?: ReadonlyArray<RoleLike> | null): boolean =>
  !!roles?.some((role) => role?.name === SUPER_ADMIN_ROLE);
