import api from "@/config/api.axios";
import { ApiData } from "@/types/api";
import { CreatePlanDto, Plan, UpdatePlanDto } from "../types/plan";

// The generated response types predate `includedModules`, `maxMenus` and `manualOrdersOnly`, so the plans they describe are read as `Plan`.
export const getPlansService = async (): Promise<Plan[]> => {
  const response = await api.get<{ data: ApiData<"/api/v1/plans", "get"> }>("/plans");
  return response.data.data as Plan[];
};

export const createPlanService = async (data: CreatePlanDto): Promise<Plan> => {
  const response = await api.post<{ data: ApiData<"/api/v1/plans", "post"> }>("/plans", data);
  return response.data.data as Plan;
};

export const updatePlanService = async (data: UpdatePlanDto): Promise<Plan> => {
  // A plan's type never changes: PUT /plans/:id answers 400 to any property it does not know, and
  // planType is one. It is dropped here even if a caller (or an `any`) still sends it.
  const { id, ...body } = data as UpdatePlanDto & { planType?: unknown };
  delete body.planType;
  const response = await api.put<{ data: ApiData<"/api/v1/plans/{id}", "put"> }>(`/plans/${id}`, body);
  return response.data.data as Plan;
};

// DELETE responds 204 (no body). The caller words a refusal itself (see getPlanDeleteErrorMessage):
// the backend's 409 message is "Data integrity violation", which does not say a subscription uses the plan.
// There is no separate "deactivate" call: PUT with `active: false` does the same and PUT with
// `active: true` brings the plan back, so the "Activo" switch of the edit form covers both.
export const deletePlanService = async (id: number): Promise<void> => {
  await api.delete(`/plans/${id}`, { skipErrorToast: true });
};
