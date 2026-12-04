import { useMutation, useQuery } from "@tanstack/react-query";
import { getFiscalModule, setFiscalModule } from "../services/fiscalModuleService";

export const fiscalModuleQueryKey = (establishmentId: number) => ["fiscal-module", establishmentId] as const;

/**
 * The invoicing module switch of one establishment. The read runs only while the dialog is open and is
 * always stale, so every open reads it again; failures are not retried (the dialog offers "Reintentar").
 * The write invalidates nothing: the establishments list shows no module state.
 */
export const useFiscalModuleAdmin = (establishmentId: number, open: boolean) => {
  const query = useQuery({
    queryKey: fiscalModuleQueryKey(establishmentId),
    queryFn: () => getFiscalModule(establishmentId),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: (enabled: boolean) => setFiscalModule(establishmentId, enabled),
  });

  return { query, mutation };
};
