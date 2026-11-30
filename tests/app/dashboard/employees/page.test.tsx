import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const services = vi.hoisted(() => ({
  employees: { getEmployeesPageService: vi.fn(), deleteEmployeeService: vi.fn() },
  establishments: { getEstablishmentsService: vi.fn() },
}));
vi.mock("@/modules/admin/services/employeeService", () => services.employees);
vi.mock("@/modules/admin/services/establishmentService", () => services.establishments);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import EmployeesPage from "@/app/(dashboard)/dashboard/employees/page";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import type { IEmployee } from "@/modules/admin/types/employee";

const makeEmployee = (overrides: Partial<IEmployee> = {}): IEmployee => ({
  id: 1,
  firstName: "Carla",
  lastName: "Gómez",
  email: "carla@example.com",
  phoneNumber: "+54 11 5555-0000",
  dateOfBirth: null,
  position: "Mesera",
  department: "Salón",
  hireDate: "2026-01-10",
  establishmentId: 12,
  userId: null,
  isActive: true,
  ...overrides,
});

const carla = makeEmployee();
const diego = makeEmployee({ id: 2, firstName: "Diego", lastName: "Sosa", email: "diego@example.com", establishmentId: 99, isActive: false });

const employeesPage = (content = [carla, diego], totalPages = 1, totalElements = content.length) => ({
  content,
  totalElements,
  totalPages,
  size: 20,
  number: 0,
});

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EmployeesPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const lastCall = () => services.employees.getEmployeesPageService.mock.calls.at(-1)?.[0];

beforeEach(() => {
  vi.clearAllMocks();
  useEstablishmentsStore.setState({ establishments: [] });
  services.employees.getEmployeesPageService.mockResolvedValue(employeesPage());
  services.employees.deleteEmployeeService.mockResolvedValue(null);
  services.establishments.getEstablishmentsService.mockResolvedValue([{ id: 12, name: "La Parrilla" }]);
});

describe("EmployeesPage: listado", () => {
  it("muestra el nombre del establecimiento en vez del id, y el id apagado si no se puede resolver", async () => {
    renderPage();

    expect(await screen.findByText("La Parrilla")).toBeInTheDocument();
    expect(screen.getByText("Establecimiento #99")).toBeInTheDocument();
    expect(screen.queryByText("12", { selector: "td" })).not.toBeInTheDocument();
  });

  it("muestra si el empleado está activo (uno sin cuenta, tras borrar su usuario, queda inactivo)", async () => {
    renderPage();

    await screen.findByText("carla@example.com");
    expect(screen.getByText("Activo")).toBeInTheDocument();
    expect(screen.getByText("Inactivo")).toBeInTheDocument();
  });

  it("sin empleados muestra un estado vacío en lugar de una celda de texto", async () => {
    services.employees.getEmployeesPageService.mockResolvedValue(employeesPage([], 0, 0));
    renderPage();

    expect(await screen.findByText("Todavía no hay empleados registrados.")).toBeInTheDocument();
  });

  it("si la carga falla muestra el error con Reintentar", async () => {
    services.employees.getEmployeesPageService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los empleados.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("carla@example.com")).toBeInTheDocument();
  });
});

describe("EmployeesPage: paginación (GET /employees es de base 0, igual que el pager)", () => {
  it("pide la página 0 al empezar y la 1 al avanzar", async () => {
    services.employees.getEmployeesPageService.mockResolvedValue(employeesPage([carla, diego], 3, 45));
    const ui = renderPage();

    await screen.findByText("carla@example.com");
    expect(lastCall()).toMatchObject({ page: 0, size: 20 });
    expect(screen.getByText("Página 1 de 3")).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Siguiente" }));

    await screen.findByText("Página 2 de 3");
    expect(lastCall()).toMatchObject({ page: 1, size: 20 });
  });
});

describe("EmployeesPage: búsqueda", () => {
  it("filtra solo la página cargada y lo dice (el backend no tiene búsqueda de empleados)", async () => {
    const ui = renderPage();
    await screen.findByText("carla@example.com");
    expect(screen.queryByText(/solo los empleados de esta página/)).not.toBeInTheDocument();
    services.employees.getEmployeesPageService.mockClear();

    await ui.type(screen.getByRole("textbox", { name: "Buscar por nombre o email" }), "diego");

    expect(screen.queryByText("carla@example.com")).not.toBeInTheDocument();
    expect(screen.getByText("diego@example.com")).toBeInTheDocument();
    expect(screen.getByText(/solo los empleados de esta página/)).toBeInTheDocument();
    expect(services.employees.getEmployeesPageService).not.toHaveBeenCalled();
  });
});

describe("EmployeesPage: eliminar", () => {
  it("pide confirmación y no borra hasta confirmar (antes borraba al primer clic)", async () => {
    const ui = renderPage();
    await screen.findByText("carla@example.com");

    await ui.click(screen.getByRole("button", { name: "Eliminar a Carla Gómez" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Carla Gómez");
    expect(services.employees.deleteEmployeeService).not.toHaveBeenCalled();
  });

  it("Cancelar no borra nada", async () => {
    const ui = renderPage();
    await screen.findByText("carla@example.com");
    await ui.click(screen.getByRole("button", { name: "Eliminar a Carla Gómez" }));

    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(services.employees.deleteEmployeeService).not.toHaveBeenCalled();
  });

  it("al confirmar borra a ese empleado, avisa y vuelve a pedir la lista", async () => {
    const ui = renderPage();
    await screen.findByText("carla@example.com");
    await ui.click(screen.getByRole("button", { name: "Eliminar a Carla Gómez" }));
    services.employees.getEmployeesPageService.mockClear();

    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(services.employees.deleteEmployeeService).toHaveBeenCalledTimes(1));
    expect(services.employees.deleteEmployeeService.mock.calls[0][0]).toBe(1);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Empleado Carla Gómez eliminado"));
    await waitFor(() => expect(services.employees.getEmployeesPageService).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("si el backend rechaza (un ticket lo referencia) el diálogo queda abierto y no se duplica el aviso", async () => {
    services.employees.deleteEmployeeService.mockRejectedValue(new Error("Request failed"));
    const ui = renderPage();
    await screen.findByText("carla@example.com");
    await ui.click(screen.getByRole("button", { name: "Eliminar a Carla Gómez" }));

    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(services.employees.deleteEmployeeService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Eliminar" })).toBeEnabled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
