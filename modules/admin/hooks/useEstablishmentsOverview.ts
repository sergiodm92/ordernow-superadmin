import { useQuery } from "@tanstack/react-query";
import { getEstablishmentsOverviewService } from "../services/establishmentService";
import { ESTABLISHMENTS_QUERY_KEY } from "./useEstablishmentsList";

/**
 * Every establishment with its owner and usage counts (GET /establishments/overview), for the
 * establishments page. It lives under the same key prefix as the plain list, so invalidating
 * `[ESTABLISHMENTS_QUERY_KEY]` after a create, edit or delete refreshes both.
 */
export const useEstablishmentsOverview = () =>
  useQuery({
    queryKey: [ESTABLISHMENTS_QUERY_KEY, "overview"],
    queryFn: getEstablishmentsOverviewService,
  });
