import api from "@/config/api.axios";
import { ApiData } from "@/types/api";
import { IEmployee } from "../types/employee";

// Employee.id and establishment FK are Postgres bigints, serialized as strings.
const toEmployee = (raw: IEmployee): IEmployee => ({
  ...raw,
  id: Number(raw.id),
  establishmentId: raw.establishmentId != null ? Number(raw.establishmentId) : raw.establishmentId,
});

export interface EmployeesPageParams {
  /** 0-based: GET /employees is 0-based, like the panel's pager. */
  page: number;
  size: number;
  sort?: string;
}

/** One page of employees (GET /employees takes `page`, `size` and `sort`; there is no text search). */
export const getEmployeesPageService = async ({ page, size, sort = "hireDate,desc" }: EmployeesPageParams) => {
  const response = await api.get<{ data: ApiData<"/api/v1/employees", "get"> }>("/employees", {
    params: { page, size, sort },
  });
  const pageResult = response.data.data;
  return {
    ...pageResult,
    content: Array.isArray(pageResult.content) ? pageResult.content.map(toEmployee) : [],
  };
};

export const deleteEmployeeService = async (id: number) => {
  const response = await api.delete<{ data: ApiData<"/api/v1/employees/{id}", "delete"> }>(`/employees/${id}`);
  return response.data.data;
};
