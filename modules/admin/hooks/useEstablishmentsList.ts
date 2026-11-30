import { useQuery } from "@tanstack/react-query";
import { getEstablishmentsService } from "../services/establishmentService";

/** Every establishment of the platform (GET /establishments), for a picker. Only fetches while `enabled`. */
export const useEstablishmentsList = (enabled = true) =>
  useQuery({
    queryKey: ["admin-establishments", "list"],
    queryFn: getEstablishmentsService,
    enabled,
  });
