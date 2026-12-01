import { useQuery } from "@tanstack/react-query";
import { getEstablishmentPlatformDetailService } from "../services/establishmentService";
import { ESTABLISHMENTS_QUERY_KEY } from "./useEstablishmentsList";

/**
 * Prefix of every establishment detail query. It sits under the establishments prefix, so the refresh that
 * follows an edit, a delete or a create refreshes an open detail page too; whatever changes an account (an
 * owner's role or plan, a member's role) refreshes it through `invalidateUserQueries`.
 */
export const ESTABLISHMENT_DETAIL_QUERY_KEY = [ESTABLISHMENTS_QUERY_KEY, "detail"] as const;

export const establishmentDetailQueryKey = (id: number) => [...ESTABLISHMENT_DETAIL_QUERY_KEY, id] as const;

interface UseEstablishmentPlatformDetailOptions {
  /** Only fetches while true: an id that is not valid, or an establishment being deleted, must not hit the API. */
  enabled?: boolean;
}

/**
 * The detail of one establishment (GET /establishments/{id}/platform-detail). A null `id` (the URL did not
 * hold a valid one) never fetches. A 4xx is not retried (see `shouldRetryQuery`), so a 404 shows at once.
 */
export const useEstablishmentPlatformDetail = (id: number | null, { enabled = true }: UseEstablishmentPlatformDetailOptions = {}) =>
  useQuery({
    queryKey: establishmentDetailQueryKey(id ?? 0),
    queryFn: () => getEstablishmentPlatformDetailService(id as number),
    enabled: enabled && id !== null,
  });
