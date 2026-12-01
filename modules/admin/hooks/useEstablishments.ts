import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useEstablishmentsStore } from "../store/establishments";
import {
  createEstablishmentService,
  deleteEstablishmentService,
  getEstablishmentService,
  getEstablishmentsService,
  updateEstablishmentService,
} from "../services/establishmentService";
import { CreateEstablishmentDto, UpdateEstablishmentDto } from "../types/establishment";
import { getApiErrorCode, getApiErrorMessage } from "../utils/apiError";
import { ESTABLISHMENTS_QUERY_KEY } from "./useEstablishmentsList";

// Failed reads, creates and updates are NOT toasted here: the axios interceptor already shows the
// backend's message once. Only the delete has its own wording (see deleteEstablishmentService).
// A create, update or delete also refreshes the react-query lists (the overview of the establishments page,
// the picker's list), which are cached apart from this hook's store.
export const useEstablishments = () => {
  const queryClient = useQueryClient();
  const { establishments, setEstablishments, addEstablishment, updateEstablishment: updateEstablishmentStore, removeEstablishment } = useEstablishmentsStore();
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);

  const fetchEstablishments = useCallback(async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      setEstablishments(await getEstablishmentsService());
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  }, [setEstablishments]);

  /** The full record of one establishment (the overview rows lack country, state and owner id, which the edit form needs). */
  const loadEstablishment = useCallback((id: number) => getEstablishmentService(id), []);

  const createEstablishment = useCallback(async (data: CreateEstablishmentDto) => {
    const newEstablishment = await createEstablishmentService(data);
    addEstablishment(newEstablishment);
    await queryClient.invalidateQueries({ queryKey: [ESTABLISHMENTS_QUERY_KEY] });
    toast.success("Establecimiento creado");
    return newEstablishment;
  }, [addEstablishment, queryClient]);

  const updateEstablishment = useCallback(async (id: number, data: UpdateEstablishmentDto) => {
    const updatedEstablishment = await updateEstablishmentService(id, data);
    updateEstablishmentStore(id, updatedEstablishment);
    await queryClient.invalidateQueries({ queryKey: [ESTABLISHMENTS_QUERY_KEY] });
    toast.success("Establecimiento actualizado");
    return updatedEstablishment;
  }, [updateEstablishmentStore, queryClient]);

  /** Resolves `true` when it was deleted, `false` when it was not (the reason is already toasted). */
  const deleteEstablishment = useCallback(async (id: number): Promise<boolean> => {
    try {
      await deleteEstablishmentService(id);
      removeEstablishment(id);
      await queryClient.invalidateQueries({ queryKey: [ESTABLISHMENTS_QUERY_KEY] });
      toast.success("Establecimiento eliminado");
      return true;
    } catch (error) {
      toast.error(
        getApiErrorCode(error) === "ESTABLISHMENT_HAS_HISTORY"
          ? "No se puede eliminar: el establecimiento tiene pedidos, pagos u otro historial."
          : getApiErrorMessage(error, "No se pudo eliminar el establecimiento")
      );
      return false;
    }
  }, [removeEstablishment, queryClient]);

  return {
    establishments,
    isLoading,
    isError,
    fetchEstablishments,
    loadEstablishment,
    createEstablishment,
    updateEstablishment,
    deleteEstablishment,
  };
};
