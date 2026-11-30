import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const users = vi.hoisted(() => ({ getUsersPageService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...users,
}));
const employees = vi.hoisted(() => ({ getEmployeesPageService: vi.fn() }));
vi.mock("@/modules/admin/services/employeeService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/employeeService")>()),
  ...employees,
}));
const establishments = vi.hoisted(() => ({ getEstablishmentsService: vi.fn() }));
vi.mock("@/modules/admin/services/establishmentService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/establishmentService")>()),
  ...establishments,
}));
const plans = vi.hoisted(() => ({ getPlansService: vi.fn() }));
vi.mock("@/modules/admin/services/planService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/planService")>()),
  ...plans,
}));
const roles = vi.hoisted(() => ({ getRolesService: vi.fn() }));
vi.mock("@/modules/admin/services/roleService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/roleService")>()),
  ...roles,
}));
const permissions = vi.hoisted(() => ({ getPermissionsService: vi.fn() }));
vi.mock("@/modules/admin/services/permissionService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/permissionService")>()),
  ...permissions,
}));

import DashboardPage from "@/app/(dashboard)/dashboard/page";
import { makePlan } from "../../helpers/plans";
import { makeAxiosError, makePermission, makeRole } from "../../helpers/rbac";

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DashboardPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

/** The card whose title is `label`. */
const card = (label: string) => {
  const title = screen.getByText(label, { selector: "span" });
  return within(title.closest("div.rounded-xl") as HTMLElement);
};

beforeEach(() => {
  vi.clearAllMocks();
  users.getUsersPageService.mockResolvedValue({ data: [], total: 1234, page: 1, size: 1 });
  employees.getEmployeesPageService.mockResolvedValue({ content: [], totalElements: 56, totalPages: 56, size: 1, number: 0 });
  establishments.getEstablishmentsService.mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
  plans.getPlansService.mockResolvedValue([
    makePlan({ id: 1, active: true }),
    makePlan({ id: 2, active: true }),
    makePlan({ id: 3, active: false }),
  ]);
  roles.getRolesService.mockResolvedValue([makeRole(), makeRole({ id: "r2" })]);
  permissions.getPermissionsService.mockResolvedValue([makePermission(), makePermission({ id: "p2" }), makePermission({ id: "p3" }), makePermission({ id: "p4" })]);
});

describe("DashboardPage: totales reales", () => {
  it("dibuja 'Inicio' y los totales que informan los listados del backend", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Inicio" })).toBeInTheDocument();
    await waitFor(() => expect(card("Usuarios").getByText("1.234")).toBeInTheDocument());
    expect(card("Establecimientos").getByText("3")).toBeInTheDocument();
    expect(card("Empleados").getByText("56")).toBeInTheDocument();
    expect(card("Planes").getByText("3")).toBeInTheDocument();
    expect(card("Planes").getByText("2 activos")).toBeInTheDocument();
    expect(card("Roles").getByText("2")).toBeInTheDocument();
    expect(card("Permisos").getByText("4")).toBeInTheDocument();
  });

  it("pide una sola fila a los listados paginados y lee el total (users 0-based en el panel, employees totalElements)", async () => {
    renderPage();

    await waitFor(() => expect(card("Usuarios").getByText("1.234")).toBeInTheDocument());
    expect(users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 1 });
    expect(employees.getEmployeesPageService).toHaveBeenCalledWith({ page: 0, size: 1 });
  });

  it("mientras carga cada tarjeta muestra su esqueleto, no un 0", () => {
    users.getUsersPageService.mockReturnValue(new Promise(() => undefined));
    renderPage();

    expect(screen.getAllByTestId("stat-card-skeleton").length).toBeGreaterThan(0);
    expect(card("Usuarios").queryByText("0")).not.toBeInTheDocument();
  });

  it("un total en cero se muestra como 0 (es un dato real)", async () => {
    establishments.getEstablishmentsService.mockResolvedValue([]);
    renderPage();

    await waitFor(() => expect(card("Establecimientos").getByText("0")).toBeInTheDocument());
  });
});

describe("DashboardPage: una tarjeta que falla", () => {
  it("muestra '—' y Reintentar en esa tarjeta, y las demás conservan su cifra", async () => {
    users.getUsersPageService.mockRejectedValue(makeAxiosError(500, "boom"));
    renderPage();

    await waitFor(() => expect(card("Usuarios").getByRole("button", { name: "Reintentar" })).toBeInTheDocument());
    expect(card("Usuarios").getByText("—")).toBeInTheDocument();
    expect(card("Usuarios").getByText("No se pudo cargar.")).toBeInTheDocument();
    expect(card("Usuarios").queryByText("0")).not.toBeInTheDocument();
    await waitFor(() => expect(card("Establecimientos").getByText("3")).toBeInTheDocument());
    expect(card("Establecimientos").queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  });

  it("Reintentar vuelve a pedir solo ese total", async () => {
    users.getUsersPageService.mockRejectedValueOnce(makeAxiosError(500, "boom"));
    const ui = renderPage();
    await waitFor(() => expect(card("Usuarios").getByRole("button", { name: "Reintentar" })).toBeInTheDocument());
    const rolesCalls = roles.getRolesService.mock.calls.length;

    await ui.click(card("Usuarios").getByRole("button", { name: "Reintentar" }));

    await waitFor(() => expect(card("Usuarios").getByText("1.234")).toBeInTheDocument());
    expect(users.getUsersPageService).toHaveBeenCalledTimes(2);
    expect(roles.getRolesService.mock.calls.length).toBe(rolesCalls);
  });
});

describe("DashboardPage: lo que ya no es falso", () => {
  it("no inventa ingresos, actividad reciente ni métodos de pago, y lo dice", async () => {
    renderPage();

    await waitFor(() => expect(card("Usuarios").getByText("1.234")).toBeInTheDocument());
    expect(screen.queryByText(/Recent Activity|Actividad reciente|Overview/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Payment Methods|Métodos de pago/i)).not.toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/métricas de ingresos y suscripciones de toda la plataforma todavía no están disponibles/i);
  });

  it("ofrece accesos rápidos a Usuarios, Establecimientos y Planes", async () => {
    renderPage();

    const quick = screen.getByRole("region", { name: "Accesos rápidos" });
    expect(within(quick).getByRole("link", { name: /Usuarios/ })).toHaveAttribute("href", "/dashboard/users");
    expect(within(quick).getByRole("link", { name: /Establecimientos/ })).toHaveAttribute("href", "/dashboard/establishments");
    expect(within(quick).getByRole("link", { name: /Planes/ })).toHaveAttribute("href", "/dashboard/plans");
    await waitFor(() => expect(card("Usuarios").getByText("1.234")).toBeInTheDocument());
  });
});
