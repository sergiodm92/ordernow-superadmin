import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  getUserByIdService,
  getUsersPageService,
  updateOwnerRoleService,
  updateStaffUserService,
  type UpdateOwnerRoleData,
  type UpdateStaffRoleData,
  type UsersPageParams,
} from "../services/userService";
import { ESTABLISHMENT_DETAIL_QUERY_KEY } from "./useEstablishmentPlatformDetail";
import { ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY, ESTABLISHMENTS_OVERVIEW_QUERY_KEY } from "./useEstablishmentsOverview";

/** Prefix of every users query: invalidate it after a create, edit or delete. */
export const USERS_QUERY_KEY = "admin-users";

/**
 * Refreshes everything the users page shows after an account changed (created, edited, deleted, a new
 * role or plan): every users page (the flat list and the "sin establecimiento" group) and the overview
 * with members (the accounts nested under each establishment) and the detail pages (their members and owner).
 * Resolves when the active ones are refetched.
 */
export const invalidateUserQueries = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: [USERS_QUERY_KEY] }),
    queryClient.invalidateQueries({ queryKey: [...ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY] }),
    queryClient.invalidateQueries({ queryKey: [...ESTABLISHMENT_DETAIL_QUERY_KEY] }),
  ]);

/** The same refresh as a function for a component to call, without touching the query client itself. */
export const useRefreshUsers = () => {
  const queryClient = useQueryClient();
  return () => invalidateUserQueries(queryClient);
};

interface UseUsersPageOptions extends UsersPageParams {
  /** Only fetches while true (the page asks for the list that its current view shows). Default: true. */
  enabled?: boolean;
}

/**
 * One page of users (0-based `page`), optionally narrowed by `query` and, with `unassigned`, to the accounts
 * that belong to no establishment. The previous page stays on screen while the next one loads, so paging and
 * typing do not blank the table.
 */
export const useUsersPage = ({ page, size, query = "", unassigned = false, enabled = true }: UseUsersPageOptions) => {
  const text = query.trim();

  return useQuery({
    // `unassigned` is part of the key only when set, so the plain list keeps the key it always had
    queryKey: [USERS_QUERY_KEY, "page", { page, size, query: text, ...(unassigned ? { unassigned } : {}) }],
    queryFn: () => getUsersPageService({ page, size, query: text, ...(unassigned ? { unassigned } : {}) }),
    placeholderData: keepPreviousData,
    enabled,
  });
};

/** One user by id (e.g. the owner of an establishment, who may not be on any loaded page). */
export const useUser = (id: string | undefined) =>
  useQuery({
    queryKey: [USERS_QUERY_KEY, "detail", id],
    queryFn: () => getUserByIdService(id as string),
    enabled: Boolean(id),
  });

/**
 * Changes the role of a staff account (PUT /users/{id}/staff). The users list is refreshed whether it
 * worked or not: a 404 or a 400 means the row on screen is out of date (deleted, or no longer staff).
 * The caller shows its own message for a failure.
 */
export const useUpdateStaffRole = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...data }: UpdateStaffRoleData & { id: string }) => updateStaffUserService(id, data),
    onSettled: () => invalidateUserQueries(queryClient),
  });
};

/**
 * Moves an owner between ROLE_ADMIN and ROLE_MULTI_ADMIN (PUT /users/{id}/admin-role). The users list
 * and the establishments overview (which gives the owner's establishment count) are refreshed whether
 * it worked or not: a 404 or a 400 means the row on screen is out of date, and a 409 means the count
 * the dialog had was. The overview with members lives under the overview key, so it is refreshed too, and
 * so are the detail pages (the owner's role chip and the member rows).
 * The caller shows its own message for a failure.
 */
export const useUpdateOwnerRole = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...data }: UpdateOwnerRoleData & { id: string }) => updateOwnerRoleService(id, data),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [USERS_QUERY_KEY] }),
        queryClient.invalidateQueries({ queryKey: ESTABLISHMENTS_OVERVIEW_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: [...ESTABLISHMENT_DETAIL_QUERY_KEY] }),
      ]),
  });
};
