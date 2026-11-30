import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getUserByIdService, getUsersPageService, type UsersPageParams } from "../services/userService";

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
