import { useQuery } from "@tanstack/react-query";
import { getEstablishmentsService } from "../services/establishmentService";

/** Prefix of every establishments query: invalidate it after a create, edit or delete. */
export const ESTABLISHMENTS_QUERY_KEY = "admin-establishments";

/** Every establishment of the platform (GET /establishments), for a picker. Only fetches while `enabled`. */
export const useEstablishmentsList = (enabled = true) =>
  useQuery({
    queryKey: [ESTABLISHMENTS_QUERY_KEY, "list"],
    queryFn: getEstablishmentsService,
    enabled,
  });
