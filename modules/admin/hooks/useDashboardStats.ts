import { useQuery } from "@tanstack/react-query";
import {
  getEmployeesTotalService,
  getEstablishmentsTotalService,
  getPermissionsTotalService,
  getPlansTotalsService,
  getRolesTotalService,
  getUsersTotalService,
} from "../services/dashboardService";

/** Prefix of every dashboard total. */
export const DASHBOARD_STATS_KEY = "dashboard-stats";

/**
 * The totals of the home, one query each: a card that fails shows its own retry and the others keep
 * their figure. They are read from the list endpoints (there is no platform-wide metrics endpoint).
 */
export const useDashboardStats = () => ({
  users: useQuery({ queryKey: [DASHBOARD_STATS_KEY, "users"], queryFn: getUsersTotalService }),
  establishments: useQuery({
    queryKey: [DASHBOARD_STATS_KEY, "establishments"],
    queryFn: getEstablishmentsTotalService,
  }),
  employees: useQuery({ queryKey: [DASHBOARD_STATS_KEY, "employees"], queryFn: getEmployeesTotalService }),
  plans: useQuery({ queryKey: [DASHBOARD_STATS_KEY, "plans"], queryFn: getPlansTotalsService }),
  roles: useQuery({ queryKey: [DASHBOARD_STATS_KEY, "roles"], queryFn: getRolesTotalService }),
  permissions: useQuery({ queryKey: [DASHBOARD_STATS_KEY, "permissions"], queryFn: getPermissionsTotalService }),
});
