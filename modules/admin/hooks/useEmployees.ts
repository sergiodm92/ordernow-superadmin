import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getEmployeesPageService, type EmployeesPageParams } from "../services/employeeService";

/** Prefix of every employees query: invalidate it after a delete. */
export const EMPLOYEES_QUERY_KEY = "admin-employees";

/** One page of employees (0-based). The previous page stays on screen while the next one loads. */
export const useEmployeesPage = ({ page, size, sort }: EmployeesPageParams) =>
  useQuery({
    queryKey: [EMPLOYEES_QUERY_KEY, "page", { page, size, sort }],
    queryFn: () => getEmployeesPageService({ page, size, sort }),
    placeholderData: keepPreviousData,
  });
