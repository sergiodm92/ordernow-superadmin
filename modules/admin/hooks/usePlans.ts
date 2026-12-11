import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createPlanService,
  deletePlanService,
  getPlansService,
  updatePlanService,
} from "../services/planService";
import { CreatePlanDto, UpdatePlanDto } from "../types/plan";
import { getPlanDeleteErrorMessage } from "../utils/deleteErrors";
import { sortPlans } from "../utils/sortPlans";

/** Exported so deleting a pricing-page feature can read the plans again (it takes the code off every plan that listed it). */
export const PLANS_QUERY_KEY = ["plans"] as const;

// One toast per outcome: a success is toasted here; a failed create or update is toasted by the
// axios interceptor with the backend's message, so there is no generic error toast here. The delete
// skips the interceptor's toast (see deletePlanService) and words its own failure.
export const usePlans = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const queryClient = useQueryClient();

  const {
    data: plans = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: PLANS_QUERY_KEY,
    queryFn: getPlansService,
    select: sortPlans,
    enabled,
  });

  const createPlan = useMutation({
    mutationFn: (data: CreatePlanDto) => createPlanService(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY });
      toast.success("Plan creado");
    },
  });

  const updatePlan = useMutation({
    mutationFn: (data: UpdatePlanDto) => updatePlanService(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY });
      toast.success("Plan actualizado");
    },
  });

  const deletePlan = useMutation({
    mutationFn: (id: number) => deletePlanService(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY });
      toast.success("Plan eliminado");
    },
    onError: (error) => {
      toast.error(getPlanDeleteErrorMessage(error));
    },
  });

  return {
    plans,
    isLoading,
    isError,
    refetch,
    createPlan,
    updatePlan,
    deletePlan,
  };
};
