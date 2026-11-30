import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createPermissionService,
  deletePermissionService,
  getPermissionsService,
  updatePermissionService,
} from "../services/permissionService";
import { CreatePermissionDTO, UpdatePermissionDTO } from "../types/permission";
import { getPermissionDeleteErrorMessage } from "../utils/deleteErrors";

export const PERMISSIONS_QUERY_KEY = ["permissions"] as const;
const ROLES_QUERY_KEY = ["roles"] as const;

// One toast per outcome: a success is toasted here; a failed create or update is toasted by the
// axios interceptor with the backend's message, so there is no generic error toast here. The delete
// skips the interceptor's toast (see deletePermissionService) and words its own failure.
export const usePermissions = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const queryClient = useQueryClient();

  const {
    data: permissions = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: PERMISSIONS_QUERY_KEY,
    queryFn: getPermissionsService,
    enabled,
  });

  const createPermission = useMutation({
    mutationFn: (data: CreatePermissionDTO) => createPermissionService(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PERMISSIONS_QUERY_KEY });
      toast.success("Permiso creado");
    },
  });

  const updatePermission = useMutation({
    mutationFn: (data: UpdatePermissionDTO) => updatePermissionService(data),
    onSuccess: () => {
      // The roles carry their permissions inside: a renamed one must show its new name there too.
      queryClient.invalidateQueries({ queryKey: PERMISSIONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
      toast.success("Permiso actualizado");
    },
  });

  const deletePermission = useMutation({
    mutationFn: (id: string) => deletePermissionService(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PERMISSIONS_QUERY_KEY });
      toast.success("Permiso eliminado");
    },
    onError: (error) => {
      toast.error(getPermissionDeleteErrorMessage(error));
    },
  });

  return {
    permissions,
    isLoading,
    isError,
    refetch,
    createPermission,
    updatePermission,
    deletePermission,
  };
};
