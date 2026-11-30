import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createRoleService,
  deleteRoleService,
  getRolesService,
  updateRoleService,
} from "../services/roleService";
import { CreateRoleDto, UpdateRoleDto } from "../types/role";
import { getRoleDeleteErrorMessage } from "../utils/deleteErrors";

const ROLES_QUERY_KEY = ["roles"] as const;

// One toast per outcome: a success is toasted here; a failed create or update is toasted by the
// axios interceptor with the backend's message, so there is no generic error toast here. The delete
// skips the interceptor's toast (see deleteRoleService) and words its own failure.
export const useRoles = () => {
  const queryClient = useQueryClient();

  const {
    data: roles = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ROLES_QUERY_KEY,
    queryFn: getRolesService,
  });

  const createRole = useMutation({
    mutationFn: (data: CreateRoleDto) => createRoleService(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
      toast.success("Rol creado");
    },
  });

  const updateRole = useMutation({
    mutationFn: (data: UpdateRoleDto) => updateRoleService(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
      toast.success("Rol actualizado");
    },
  });

  const deleteRole = useMutation({
    mutationFn: (id: string) => deleteRoleService(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
      toast.success("Rol eliminado");
    },
    onError: (error) => {
      toast.error(getRoleDeleteErrorMessage(error));
    },
  });

  return {
    roles,
    isLoading,
    isError,
    refetch,
    createRole,
    updateRole,
    deleteRole,
  };
};
