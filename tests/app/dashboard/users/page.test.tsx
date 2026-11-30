import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const services = vi.hoisted(() => ({
  users: { getUsersPageService: vi.fn() },
  plans: { getPlansService: vi.fn() },
  subscriptions: { getUsersSubscriptionsService: vi.fn(), assignPlanService: vi.fn() },
  establishments: { getEstablishmentsService: vi.fn() },
  roles: { getRolesService: vi.fn() },
}));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...services.users,
}));
vi.mock("@/modules/admin/services/planService", () => services.plans);
vi.mock("@/modules/admin/services/subscriptionService", () => services.subscriptions);
vi.mock("@/modules/admin/services/establishmentService", () => services.establishments);
vi.mock("@/modules/admin/services/roleService", () => services.roles);
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import UsersPage from "@/app/(dashboard)/dashboard/users/page";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import { roleNamed } from "../../../helpers/auth";
import { makeAdminUser } from "../../../helpers/users";

const ana = makeAdminUser({ id: "u-ana", firstName: "Ana", lastName: "García", email: "ana@example.com" });
const beto = makeAdminUser({
  id: "u-beto",
  firstName: "Beto",
  lastName: "Pérez",
  email: "beto@example.com",
  isEmailVerified: false,
  roles: [{ ...roleNamed("ROLE_WAITER"), id: "role-waiter" }],
});
const locked = makeAdminUser({ id: "u-lock", firstName: "Lola", lastName: "Ruiz", email: "lola@example.com", accountLocked: true });

const pageOf = (data = [ana, beto], total = data.length) => ({ data, total, page: 1, size: 10 });

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <UsersPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const lastCall = () => services.users.getUsersPageService.mock.calls.at(-1)?.[0];

beforeEach(() => {
  vi.clearAllMocks();
  useEstablishmentsStore.setState({ establishments: [] });
  services.users.getUsersPageService.mockResolvedValue(pageOf());
  services.plans.getPlansService.mockResolvedValue([]);
  services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([]);
  services.establishments.getEstablishmentsService.mockResolvedValue([]);
  services.roles.getRolesService.mockResolvedValue([roleNamed("ROLE_ADMIN"), roleNamed("ROLE_WAITER")]);
});

describe("UsersPage: listado", () => {
  it("dibuja el encabezado en español, la acción 'Nuevo usuario' arriba a la derecha y la tabla", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Usuarios" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo usuario" })).toBeInTheDocument();
    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Usuario" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Estado" })).toBeInTheDocument();
    // Sin columna de ID (empujaba las acciones fuera de pantalla); el id completo queda en el tooltip del nombre
    expect(screen.queryByRole("columnheader", { name: "ID" })).not.toBeInTheDocument();
    expect(screen.getByText("Ana García").closest("div")).toHaveAttribute("title", `ID: ${ana.id}`);
    expect(screen.queryByText(/All Users|Add User|Previous|Next/)).not.toBeInTheDocument();
  });

  it("muestra el estado de la cuenta según lo que informa el backend", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([ana, beto, locked]));
    renderPage();

    await screen.findByText("ana@example.com");
    expect(screen.getByText("Verificado")).toBeInTheDocument();
    expect(screen.getByText("Email sin verificar")).toBeInTheDocument();
    expect(screen.getByText("Bloqueado")).toBeInTheDocument();
  });

  it("cada acción de la fila es un botón de ícono con nombre accesible", async () => {
    renderPage();

    await screen.findByText("ana@example.com");
    expect(screen.getByRole("button", { name: "Editar a Ana García" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar a Ana García" })).toBeInTheDocument();
  });

  it("sin usuarios muestra un estado vacío", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([], 0));
    renderPage();

    expect(await screen.findByText("Todavía no hay usuarios registrados.")).toBeInTheDocument();
  });

  it("si la carga falla muestra el error con Reintentar, y reintenta", async () => {
    services.users.getUsersPageService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los usuarios.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();
  });
});

describe("UsersPage: paginación (la UI cuenta desde 0; el backend, desde 1)", () => {
  it("pide la página 0 de la UI al empezar y la siguiente al avanzar, y vuelve a la anterior", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([ana, beto], 25));
    const ui = renderPage();

    await screen.findByText("ana@example.com");
    expect(lastCall()).toEqual({ page: 0, size: 10, query: "" });
    expect(screen.getByText("Página 1 de 3")).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Siguiente" }));
    await screen.findByText("Página 2 de 3");
    expect(lastCall()).toEqual({ page: 1, size: 10, query: "" });

    await ui.click(screen.getByRole("button", { name: "Anterior" }));
    await screen.findByText("Página 1 de 3");
    expect(lastCall()).toEqual({ page: 0, size: 10, query: "" });
  });

  it("no muestra el paginador si todo entra en una página", async () => {
    renderPage();

    await screen.findByText("ana@example.com");
    expect(screen.queryByRole("navigation", { name: "Paginación" })).not.toBeInTheDocument();
  });
});

describe("UsersPage: búsqueda en el servidor", () => {
  it("manda el texto al backend (no filtra solo la página) y vuelve a la página 0", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([ana, beto], 25));
    const ui = renderPage();
    await screen.findByText("ana@example.com");
    await ui.click(screen.getByRole("button", { name: "Siguiente" }));
    await screen.findByText("Página 2 de 3");

    services.users.getUsersPageService.mockResolvedValue(pageOf([beto], 1));
    await ui.type(screen.getByRole("textbox", { name: "Buscar por nombre o email" }), "bet");

    await waitFor(() => expect(lastCall()).toEqual({ page: 0, size: 10, query: "bet" }));
    await waitFor(() => expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument());
    expect(screen.getByText("beto@example.com")).toBeInTheDocument();
    expect(screen.getByText(/1 usuario para «bet»/)).toBeInTheDocument();
  });

  it("espera a que se termine de escribir: una sola búsqueda, no una por letra", async () => {
    const ui = renderPage();
    await screen.findByText("ana@example.com");
    services.users.getUsersPageService.mockClear();

    await ui.type(screen.getByRole("textbox", { name: "Buscar por nombre o email" }), "garcia");

    await waitFor(() => expect(lastCall()).toEqual({ page: 0, size: 10, query: "garcia" }));
    const queries = services.users.getUsersPageService.mock.calls.map(([params]) => params.query);
    expect(queries).toEqual(["garcia"]);
  });

  it("sin resultados lo dice con el texto buscado", async () => {
    const ui = renderPage();
    await screen.findByText("ana@example.com");

    services.users.getUsersPageService.mockResolvedValue(pageOf([], 0));
    await ui.type(screen.getByRole("textbox", { name: "Buscar por nombre o email" }), "zzz");

    expect(await screen.findByText("Ningún usuario coincide con «zzz».")).toBeInTheDocument();
  });
});

describe("UsersPage: filtros que solo recortan la página cargada", () => {
  const pickRole = async (ui: ReturnType<typeof userEvent.setup>, roleName: string) => {
    await ui.click(screen.getByRole("combobox", { name: "Filtrar por rol" }));
    await ui.click(await screen.findByRole("option", { name: roleName }));
  };

  it("el filtro por rol achica la tabla sin pedir nada nuevo al backend, y lo avisa", async () => {
    const ui = renderPage();
    await screen.findByText("ana@example.com");
    expect(screen.queryByText(/solo a los usuarios de esta página/)).not.toBeInTheDocument();
    services.users.getUsersPageService.mockClear();

    await pickRole(ui, "ROLE_WAITER");

    expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument();
    expect(screen.getByText("beto@example.com")).toBeInTheDocument();
    expect(screen.getByText(/solo a los usuarios de esta página/)).toBeInTheDocument();
    expect(services.users.getUsersPageService).not.toHaveBeenCalled();
  });

  it("'Solo dueños' deja los usuarios que son dueños de algún establecimiento", async () => {
    services.establishments.getEstablishmentsService.mockResolvedValue([
      { id: 1, name: "La Parrilla", userOwnerId: "u-beto" },
    ]);
    const ui = renderPage();
    await screen.findByText("ana@example.com");

    await ui.click(screen.getByRole("combobox", { name: "Filtrar por dueños" }));
    await ui.click(await screen.findByRole("option", { name: "Solo dueños" }));

    await waitFor(() => expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument());
    expect(screen.getByText("beto@example.com")).toBeInTheDocument();
    expect(screen.getByText("La Parrilla")).toBeInTheDocument();
  });

  it("si ningún usuario de la página cumple, el vacío lo aclara", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([ana]));
    const ui = renderPage();
    await screen.findByText("ana@example.com");

    await pickRole(ui, "ROLE_WAITER");

    expect(await screen.findByText("Ningún usuario de esta página cumple con los filtros.")).toBeInTheDocument();
  });
});

describe("UsersPage: editar y eliminar", () => {
  it("Editar abre el diálogo con los datos de esa fila", async () => {
    const ui = renderPage();
    await screen.findByText("beto@example.com");

    await ui.click(screen.getByRole("button", { name: "Editar a Beto Pérez" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Editar usuario" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Email")).toHaveValue("beto@example.com");
    expect(within(dialog).getByLabelText("Nombre")).toHaveValue("Beto");
  });

  it("Eliminar pide confirmación en un diálogo (no en un toast)", async () => {
    const ui = renderPage();
    await screen.findByText("beto@example.com");

    await ui.click(screen.getByRole("button", { name: "Eliminar a Beto Pérez" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Beto Pérez");
    expect(within(dialog).getByRole("button", { name: "Eliminar" })).toBeInTheDocument();
  });
});
