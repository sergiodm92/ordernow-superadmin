import api from "@/config/api.axios";
import { isWordedPlanAssignmentError } from "@/modules/billing/utils/billingErrors";
import type { UserSubscription } from "../types/subscription";

/** Cuántos usuarios admite GET /subscriptions/admin/users por llamada. */
export const MAX_SUBSCRIPTION_USER_IDS = 100;

/**
 * La suscripción guardada de cada usuario pedido. Un usuario sin suscripción guardada (FREE
 * implícita) no viene en la respuesta: quien llama lo trata como FREE.
 */
export const getUsersSubscriptionsService = async (userIds: string[]): Promise<UserSubscription[]> => {
  const unique = Array.from(new Set(userIds));
  if (unique.length === 0) return [];
  // Una sola lista separada por comas: axios serializaría un array como `userIds[]=…`, que el backend no lee.
  const response = await api.get("/subscriptions/admin/users", {
    params: { userIds: unique.slice(0, MAX_SUBSCRIPTION_USER_IDS).join(",") },
  });
  return response.data.data;
};

/** The only body the plan route takes from this panel: FREE, which takes back the plan that was assigned to the owner. */
interface TakeBackPlanBody {
  planType: "FREE";
}

/**
 * Takes back the plan that was assigned to the owner by hand (PUT with FREE): from then on each restaurant keeps only its
 * own free period or payments. A plan belongs to one restaurant, so the backend refuses any paid type with 409
 * `PLAN_ASSIGNMENT_IS_PER_RESTAURANT`, and answers 409 `SUBSCRIPTION_BILLED_BY_PROVIDER` while Stripe or Mercado Pago may
 * still charge the owner (they have to cancel first). The first one is worded in Spanish by the panel (so the interceptor
 * skips its toast); the second one already comes in Spanish and keeps the interceptor's toast.
 */
export const removeAssignedPlanService = async (userId: string): Promise<UserSubscription> => {
  const body: TakeBackPlanBody = { planType: "FREE" };
  const response = await api.put(`/subscriptions/admin/users/${userId}/plan`, body, {
    skipErrorToast: isWordedPlanAssignmentError,
  });
  return response.data.data;
};
