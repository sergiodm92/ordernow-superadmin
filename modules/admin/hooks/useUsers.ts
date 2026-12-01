import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getUserByIdService,
  getUsersPageService,
  updateOwnerRoleService,
  updateStaffUserService,
  type UpdateOwnerRoleData,
  type UpdateStaffRoleData,
  type UsersPageParams,
} from "../services/userService";
import { ESTABLISHMENTS_OVERVIEW_QUERY_KEY } from "./useEstablishmentsOverview";

/** Prefix of every users query: invalidate it after a create, edit or delete. */
export const USERS_QUERY_KEY = "admin-users";

/**
 * One page of users (0-based `page`), optionally narrowed by `query`. The previous page stays on
 * screen while the next one loads, so paging and typing do not blank the table.
 */
export const useUsersPage = ({ page, size, query = "" }: UsersPageParams) => {
  const text = query.trim();

  return useQuery({
    queryKey: [USERS_QUERY_KEY, "page", { page, size, query: text }],
    queryFn: () => getUsersPageService({ page, size, query: text }),
    placeholderData: keepPreviousData,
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
    onSettled: () => queryClient.invalidateQueries({ queryKey: [USERS_QUERY_KEY] }),
  });
};

/**
 * Moves an owner between ROLE_ADMIN and ROLE_MULTI_ADMIN (PUT /users/{id}/admin-role). The users list
 * and the establishments overview (which gives the owner's establishment count) are refreshed whether
 * it worked or not: a 404 or a 400 means the row on screen is out of date, and a 409 means the count
 * the dialog had was. The caller shows its own message for a failure.
 */
export const useUpdateOwnerRole = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...data }: UpdateOwnerRoleData & { id: string }) => updateOwnerRoleService(id, data),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [USERS_QUERY_KEY] }),
        queryClient.invalidateQueries({ queryKey: ESTABLISHMENTS_OVERVIEW_QUERY_KEY }),
      ]),
  });
};
