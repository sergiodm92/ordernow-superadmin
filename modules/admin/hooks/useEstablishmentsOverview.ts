import { useQuery } from "@tanstack/react-query";
import {
  getEstablishmentsOverviewService,
  getEstablishmentsOverviewWithMembersService,
} from "../services/establishmentService";
import { ESTABLISHMENTS_QUERY_KEY } from "./useEstablishmentsList";

/** Key of the overview query, for whoever has to refresh it (e.g. after an owner changes role). */
export const ESTABLISHMENTS_OVERVIEW_QUERY_KEY = [ESTABLISHMENTS_QUERY_KEY, "overview"] as const;

/**
 * Key of the overview WITH members (the users page). A cache entry of its own, so the establishments
 * page, which reads the plain overview, never downloads the members. It sits under the overview key, so
 * refreshing the overview (or the whole establishments prefix) refreshes it too.
 */
export const ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY = [...ESTABLISHMENTS_OVERVIEW_QUERY_KEY, "members"] as const;

/**
 * Every establishment with its owner and usage counts (GET /establishments/overview), for the
 * establishments page. It lives under the same key prefix as the plain list, so invalidating
 * `[ESTABLISHMENTS_QUERY_KEY]` after a create, edit or delete refreshes both. Only fetches while `enabled`.
 */
export const useEstablishmentsOverview = (enabled = true) =>
  useQuery({
    queryKey: ESTABLISHMENTS_OVERVIEW_QUERY_KEY,
    queryFn: getEstablishmentsOverviewService,
    enabled,
  });

/**
 * The overview with the members of every establishment (GET /establishments/overview?includeMembers=true),
 * for the users page grouped by establishment. Only fetches while `enabled`.
 */
export const useEstablishmentsOverviewWithMembers = (enabled = true) =>
  useQuery({
    queryKey: ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY,
    queryFn: getEstablishmentsOverviewWithMembersService,
    enabled,
  });
