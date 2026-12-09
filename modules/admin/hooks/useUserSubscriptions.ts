import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRefreshBilling } from "@/modules/billing/hooks/useBilling";
import { getUsersSubscriptionsService, removeAssignedPlanService } from "../services/subscriptionService";
import type { UserSubscription } from "../types/subscription";
import { ESTABLISHMENT_DETAIL_QUERY_KEY } from "./useEstablishmentPlatformDetail";
import { ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY } from "./useEstablishmentsOverview";

const KEY = "admin-user-subscriptions";

/**
 * La suscripción de cada usuario de `userIds` (los dueños de la página que se está viendo), indexada
 * por id de usuario. Un usuario que no está en el mapa tiene la FREE implícita.
 */
export const useUserSubscriptions = (userIds: string[]) => {
  const ids = Array.from(new Set(userIds)).sort();

  const { data, isLoading, isError } = useQuery({
    queryKey: [KEY, ids],
    queryFn: () => getUsersSubscriptionsService(ids),
    enabled: ids.length > 0,
    select: (subscriptions: UserSubscription[]) => new Map(subscriptions.map((s) => [s.userId, s])),
  });

  return { subscriptions: data ?? new Map<string, UserSubscription>(), isLoading, isError };
};

/** Takes back the plan that was assigned to an owner (the only thing the plan route does now): the mutation takes the user id. */
export const useRemoveAssignedPlan = () => {
  const queryClient = useQueryClient();
  const refreshBilling = useRefreshBilling();

  return useMutation({
    mutationFn: (userId: string) => removeAssignedPlanService(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [KEY] });
      // The owner rows of the users page grouped by establishment show the plan that came with the members.
      queryClient.invalidateQueries({ queryKey: [...ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY] });
      // The detail page of an establishment shows the owner's plan, its limits and its usage.
      queryClient.invalidateQueries({ queryKey: [...ESTABLISHMENT_DETAIL_QUERY_KEY] });
      // What the owner's plan covered is what each establishment is entitled to: its subscription tab, the subscribers table.
      refreshBilling();
    },
  });
};
