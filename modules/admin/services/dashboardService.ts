import { getEmployeesPageService } from "./employeeService";
import { getEstablishmentsService } from "./establishmentService";
import { getPermissionsService } from "./permissionService";
import { getPlansService } from "./planService";
import { getRolesService } from "./roleService";
import { getUsersPageService } from "./userService";

// The backend has no platform-wide metrics endpoint, so the home shows the totals the list
// endpoints already report. A paginated list is asked for ONE row and its total is read; a list
// that is not paginated (establishments, plans, roles, permissions) is small and counted as it comes.

export interface PlansTotals {
  total: number;
  active: number;
}

/** GET /users/all, 1 row: `total` is the whole count. */
export const getUsersTotalService = async (): Promise<number> => {
  const { total } = await getUsersPageService({ page: 0, size: 1 });
  return total;
};

/** GET /employees, 1 row: `totalElements` is the whole count. */
export const getEmployeesTotalService = async (): Promise<number> => {
  const { totalElements } = await getEmployeesPageService({ page: 0, size: 1 });
  return totalElements;
};

export const getEstablishmentsTotalService = async (): Promise<number> => (await getEstablishmentsService()).length;

export const getPlansTotalsService = async (): Promise<PlansTotals> => {
  const plans = await getPlansService();
  return { total: plans.length, active: plans.filter((plan) => plan.active !== false).length };
};

export const getRolesTotalService = async (): Promise<number> => (await getRolesService()).length;

export const getPermissionsTotalService = async (): Promise<number> => (await getPermissionsService()).length;
