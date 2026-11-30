import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useEstablishmentsStore } from "../store/establishments";
import {
  createEstablishmentService,
  deleteEstablishmentService,
  getEstablishmentsService,
  updateEstablishmentService,
} from "../services/establishmentService";
import { CreateEstablishmentDto, UpdateEstablishmentDto } from "../types/establishment";
import { getApiErrorCode, getApiErrorMessage } from "../utils/apiError";

// Failed reads, creates and updates are NOT toasted here: the axios interceptor already shows the
// backend's message once. Only the delete has its own wording (see deleteEstablishmentService).
export const useEstablishments = () => {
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

  const createEstablishment = useCallback(async (data: CreateEstablishmentDto) => {
    const newEstablishment = await createEstablishmentService(data);
    addEstablishment(newEstablishment);
    toast.success("Establecimiento creado");
    return newEstablishment;
  }, [addEstablishment]);

  const updateEstablishment = useCallback(async (id: number, data: UpdateEstablishmentDto) => {
    const updatedEstablishment = await updateEstablishmentService(id, data);
    updateEstablishmentStore(id, updatedEstablishment);
    toast.success("Establecimiento actualizado");
    return updatedEstablishment;
  }, [updateEstablishmentStore]);

  /** Resolves `true` when it was deleted, `false` when it was not (the reason is already toasted). */
  const deleteEstablishment = useCallback(async (id: number): Promise<boolean> => {
    try {
      await deleteEstablishmentService(id);
      removeEstablishment(id);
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
  }, [removeEstablishment]);

  return {
    establishments,
    isLoading,
    isError,
    fetchEstablishments,
    createEstablishment,
    updateEstablishment,
    deleteEstablishment,
  };
};
