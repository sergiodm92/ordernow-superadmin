import api from "@/config/api.axios";
import { ApiBody, ApiData } from "@/types/api";

export type CreateUserData = ApiBody<"/api/v1/auth/register", "post">;

// `roles` is accepted by PUT /users/{id} but ignored (the only way to change a staff role is PUT
// /users/{id}/staff), so the panel does not send it.
export type UpdateUserData = Omit<ApiBody<"/api/v1/users/{id}", "put">, "roles"> & { id: string };

/** The staff roles PUT /users/{id}/staff accepts (`ROLE_WAITER`, `ROLE_CASHIER`, `ROLE_TICKET_HANDLER`, `ROLE_DELIVERY`). */
export type StaffRole = NonNullable<ApiBody<"/api/v1/users/{id}/staff", "put">["role"]>;

/**
 * The one field of PUT /users/{id}/staff this panel sends. The backend rejects keys it does not know
 * (400), and `role` replaces the roles of the account: it ends up holding that role alone.
 */
export type UpdateStaffRoleData = { role: StaffRole };

/** The roles PUT /users/{id}/admin-role accepts for an owner account: `ROLE_ADMIN` and `ROLE_MULTI_ADMIN`. */
export type OwnerRole = ApiBody<"/api/v1/users/{id}/admin-role", "put">["role"];

/**
 * The one field of PUT /users/{id}/admin-role this panel sends. The backend rejects keys it does not
 * know (400), and `role` replaces the roles of the account: it ends up holding that role alone.
 */
export type UpdateOwnerRoleData = { role: OwnerRole };

/**
 * POST /auth/register hashes the password and may send the verification email before it answers, so
 * it can take longer than the 10 s of the shared client. A timeout here is dangerous (the user may
 * still be created without the admin ever seeing the temporary password), so it gets more room.
 */
export const REGISTER_TIMEOUT_MS = 30_000;

export const createUserService = async (createUserData: CreateUserData) => {
  const response = await api.post<{ data: ApiData<"/api/v1/auth/register", "post"> }>(
    "/auth/register",
    createUserData,
    { timeout: REGISTER_TIMEOUT_MS }
  );
  return response.data.data;
};

export const updateUserService = async (updateUserData: UpdateUserData) => {
  const { id, ...data } = updateUserData;
  const response = await api.put<{ data: ApiData<"/api/v1/users/{id}", "put"> }>(`/users/${id}`, data);
  return response.data.data;
};

/**
 * Changes the role of a staff account (waiter, cashier, ticket handler, delivery). The employee record
 * moves to the position and department of the new role. Only `{ role }` goes out, whatever the caller
 * passes. The caller shows its own message for a failure, so the shared client does not toast it.
 */
export const updateStaffUserService = async (id: string, { role }: UpdateStaffRoleData) => {
  const response = await api.put<{ data: ApiData<"/api/v1/users/{id}/staff", "put"> }>(
    `/users/${id}/staff`,
    { role },
    { skipErrorToast: true }
  );
  return response.data.data;
};

/**
 * Moves an owner account between `ROLE_ADMIN` and `ROLE_MULTI_ADMIN`. Only `{ role }` goes out,
 * whatever the caller passes. The answer is the user plus `ownedEstablishments`. The caller shows its
 * own message for a failure (the 409 carries the number of establishments), so the shared client does
 * not toast it.
 */
export const updateOwnerRoleService = async (id: string, { role }: UpdateOwnerRoleData) => {
  const response = await api.put<{ data: ApiData<"/api/v1/users/{id}/admin-role", "put"> }>(
    `/users/${id}/admin-role`,
    { role },
    { skipErrorToast: true }
  );
  return response.data.data;
};

export const getUserByIdService =async (id: string) => {
  const response = await api.get<{ data: ApiData<"/api/v1/users/{id}", "get"> }>(`/users/${id}`);
  return response.data.data;
};

export const deleteUserService = async (id: string) => {
  const response = await api.delete<{ data: ApiData<"/api/v1/users/{id}", "delete"> }>(`/users/${id}`);
  return response.data.data;
};

/** The most users the backend returns per page, in both /users/all and /users/search. */
export const MAX_USERS_PAGE_SIZE = 100;

/** Longest search text the panel sends. */
export const MAX_USER_SEARCH_LENGTH = 100;

export interface UsersPageParams {
  /** 0-based, like the panel's pager. This service is the only place that turns it into the backend's base. */
  page: number;
  size: number;
  /** Free text matched by the backend against first name, last name and email. Empty lists everyone. */
  query?: string;
  /**
   * Only the accounts that belong to no establishment (they own none and have no ACTIVE employee record:
   * customers, super admins, owners without one, deactivated staff). `total` counts only those. Sent as
   * `unassigned=true` or not sent at all: `false` would mean "no filter", not "only the assigned ones".
   */
  unassigned?: boolean;
}

/**
 * The backend runs the search text through `ILIKE '%text%'`, where `%` and `_` are wildcards. A user
 * who types "a_b" wants those three characters, so the wildcards (and the escape character) are escaped.
 */
export const escapeSearchText = (text: string): string => text.replace(/[\\%_]/g, "\\$&");

/**
 * One page of users, newest first. Both endpoints are 1-based (`page >= 1`): GET /users/all lists
 * everyone, GET /users/search narrows by text. The returned `page` is the backend's 1-based one.
 */
export const getUsersPageService = async ({ page, size, query = "", unassigned = false }: UsersPageParams) => {
  const text = query.trim();
  const backendPage = page + 1;
  const filter = unassigned ? { unassigned: true } : {};

  if (text === "") {
    const response = await api.get<{ data: ApiData<"/api/v1/users/all", "get"> }>("/users/all", {
      params: { page: backendPage, size, ...filter },
    });
    return response.data.data;
  }

  const response = await api.get<{ data: ApiData<"/api/v1/users/search", "get"> }>("/users/search", {
    params: { page: backendPage, size, query: escapeSearchText(text), ...filter },
  });
  return response.data.data;
};
