import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const services = vi.hoisted(() => ({
  roles: {
    getRolesService: vi.fn(),
    createRoleService: vi.fn(),
    updateRoleService: vi.fn(),
    deleteRoleService: vi.fn(),
  },
  permissions: { getPermissionsService: vi.fn() },
}));
vi.mock("@/modules/admin/services/roleService", () => services.roles);
vi.mock("@/modules/admin/services/permissionService", () => services.permissions);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import RolesPage from "@/app/(dashboard)/dashboard/roles/page";
import { makeAxiosError, makePermission, makeRole } from "../../../helpers/rbac";

const userRead = makePermission();
const userUpdate = makePermission({ id: "perm-user-update", name: "user:update", description: "Update users" });
const orderRead = makePermission({ id: "perm-order-read", name: "order:read", description: "Read orders" });

const admin = makeRole({
  id: "role-admin",
  name: "ROLE_ADMIN",
  description: "Restaurant administrator",
  level: 2,
  permissions: [userRead, userUpdate],
});
const host = makeRole({ id: "role-host", name: "ROLE_HOST", description: "Greets guests", level: 7, permissions: [] });
const user = makeRole({
  id: "role-user",
  name: "ROLE_USER",
  description: "Regular user",
  level: 8,
  isDefault: true,
  permissions: [orderRead],
});

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RolesPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  services.roles.getRolesService.mockResolvedValue([user, host, admin]);
  services.roles.createRoleService.mockResolvedValue(host);
  services.roles.updateRoleService.mockResolvedValue(admin);
  services.roles.deleteRoleService.mockResolvedValue(undefined);
  services.permissions.getPermissionsService.mockResolvedValue([userRead, userUpdate, orderRead]);
});

describe("RolesPage: listado", () => {
  it("dibuja el encabezado en español, la acción 'Nuevo rol' arriba y la tabla con columnas en español", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Roles" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo rol" })).toBeInTheDocument();
    expect(await screen.findByText("ROLE_ADMIN")).toBeInTheDocument();
    for (const name of ["Nombre", "Descripción", "Nivel", "Estado", "Permisos", "Acciones"]) {
      expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
    }
    expect(screen.queryByText(/Search roles|Create Role|Permissions|Actions|Status|Custom|Default/)).not.toBeInTheDocument();
  });

  it("ordena del rol más privilegiado (nivel 1) al menos privilegiado", async () => {
    renderPage();

    await screen.findByText("ROLE_ADMIN");
    const names = screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0].textContent);
    expect(names).toEqual(["ROLE_ADMIN", "ROLE_HOST", "ROLE_USER"]);
  });

  it("marca el rol por defecto con una pastilla y cuenta los permisos de cada uno", async () => {
    renderPage();

    await screen.findByText("ROLE_ADMIN");
    expect(screen.getAllByText("Por defecto")).toHaveLength(1);
    expect(within(screen.getByText("ROLE_USER").closest("tr")!).getByText("Por defecto")).toBeInTheDocument();
    expect(screen.getByText("2 permisos")).toBeInTheDocument();
    expect(screen.getByText("1 permiso")).toBeInTheDocument();
    expect(screen.getByText("0 permisos")).toBeInTheDocument();
  });

  it("cada acción de la fila es un botón de ícono con nombre accesible", async () => {
    renderPage();

    await screen.findByText("ROLE_ADMIN");
    expect(screen.getByRole("button", { name: "Ver el detalle de ROLE_ADMIN" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar ROLE_ADMIN" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar ROLE_ADMIN" })).toBeInTheDocument();
  });

  it("la búsqueda filtra por nombre o descripción", async () => {
    const ui = renderPage();
    await screen.findByText("ROLE_ADMIN");

    await ui.type(screen.getByPlaceholderText("Buscar roles..."), "guests");

    expect(screen.getByText("ROLE_HOST")).toBeInTheDocument();
    expect(screen.queryByText("ROLE_ADMIN")).not.toBeInTheDocument();
  });

  it("sin roles muestra un estado vacío con la acción de crear", async () => {
    services.roles.getRolesService.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("Todavía no hay roles creados.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Nuevo rol" })).toHaveLength(2);
  });

  it("si la carga falla muestra el error con Reintentar, y reintenta", async () => {
    services.roles.getRolesService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los roles.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("ROLE_ADMIN")).toBeInTheDocument();
  });

  it("no pide los permisos solo por ver la lista: los pide al abrir el formulario", async () => {
    const ui = renderPage();
    await screen.findByText("ROLE_ADMIN");
    expect(services.permissions.getPermissionsService).not.toHaveBeenCalled();

    await ui.click(screen.getByRole("button", { name: "Nuevo rol" }));

    await within(await screen.findByRole("dialog")).findByRole("checkbox", { name: /user:read/ });
    expect(services.permissions.getPermissionsService).toHaveBeenCalledTimes(1);
  });

  it("si los permisos no cargan, el formulario lo dice y deja reintentar", async () => {
    services.permissions.getPermissionsService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();
    await screen.findByText("ROLE_ADMIN");

    await ui.click(screen.getByRole("button", { name: "Nuevo rol" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText("No se pudieron cargar los permisos.")).toBeInTheDocument();
    await ui.click(dialog.getByRole("button", { name: "Reintentar" }));

    expect(await dialog.findByRole("checkbox", { name: /user:read/ })).toBeInTheDocument();
  });

  it("el detalle muestra los permisos del rol como etiquetas", async () => {
    const ui = renderPage();
    await ui.click(await screen.findByRole("button", { name: "Ver el detalle de ROLE_ADMIN" }));

    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Detalles del rol")).toBeInTheDocument();
    expect(dialog.getByText("Permisos (2)")).toBeInTheDocument();
    expect(dialog.getByText("user:read")).toBeInTheDocument();
    expect(dialog.getByText("user:update")).toBeInTheDocument();
  });
});

describe("RolesPage: crear", () => {
  const openCreate = async (ui: ReturnType<typeof userEvent.setup>) => {
    await screen.findByText("ROLE_ADMIN");
    await ui.click(screen.getByRole("button", { name: "Nuevo rol" }));
    return within(await screen.findByRole("dialog"));
  };

  // Antes el nivel arrancaba en 0; el backend usa 8 (1 = máximo privilegio).
  it("el formulario arranca con los valores del backend: nivel 8 y sin marca de por defecto", async () => {
    const ui = renderPage();
    const dialog = await openCreate(ui);

    expect(dialog.getByLabelText("Nivel")).toHaveValue(8);
    expect(dialog.getByRole("switch", { name: "Rol por defecto" })).toHaveAttribute("aria-checked", "false");
    expect(dialog.getByText(/1 es el máximo privilegio y 8 el mínimo/)).toBeInTheDocument();
    expect(dialog.getByText(/Informativo: el backend no hace nada con esta marca/)).toBeInTheDocument();
  });

  it("crea el rol con nombre en mayúsculas, level, isDefault y permissionIds (nunca `permissions`)", async () => {
    const ui = renderPage();
    const dialog = await openCreate(ui);

    await ui.type(dialog.getByLabelText("Nombre"), "role_cook");
    await ui.type(dialog.getByLabelText("Descripción"), "Cooks the food");
    await ui.clear(dialog.getByLabelText("Nivel"));
    await ui.type(dialog.getByLabelText("Nivel"), "6");
    await ui.click(dialog.getByRole("switch", { name: "Rol por defecto" }));
    await ui.click(dialog.getByRole("checkbox", { name: /order:read/ }));
    await ui.click(dialog.getByRole("button", { name: "Crear rol" }));

    await waitFor(() => expect(services.roles.createRoleService).toHaveBeenCalledTimes(1));
    expect(services.roles.createRoleService).toHaveBeenCalledWith({
      name: "ROLE_COOK",
      description: "Cooks the food",
      isDefault: true,
      level: 6,
      permissionIds: ["perm-order-read"],
    });
    expect(services.roles.updateRoleService).not.toHaveBeenCalled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Rol creado"));
    expect(toast.success).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("rechaza un nombre sin ROLE_ y un nivel fuera de rango, sin llamar al backend", async () => {
    const ui = renderPage();
    const dialog = await openCreate(ui);

    await ui.type(dialog.getByLabelText("Nombre"), "COOK");
    await ui.type(dialog.getByLabelText("Descripción"), "Cooks");
    await ui.clear(dialog.getByLabelText("Nivel"));
    await ui.type(dialog.getByLabelText("Nivel"), "0");
    await ui.click(dialog.getByRole("button", { name: "Crear rol" }));

    expect(await dialog.findByText(/Debe empezar con ROLE_/)).toBeInTheDocument();
    expect(dialog.getByText(/El nivel va de 1/)).toBeInTheDocument();
    expect(services.roles.createRoleService).not.toHaveBeenCalled();
  });

  it("si el backend rechaza el alta el diálogo sigue abierto y la pantalla no suma un toast", async () => {
    services.roles.createRoleService.mockRejectedValueOnce(makeAxiosError(400, "Role 'ROLE_COOK' already exists"));
    const ui = renderPage();
    const dialog = await openCreate(ui);

    await ui.type(dialog.getByLabelText("Nombre"), "ROLE_COOK");
    await ui.type(dialog.getByLabelText("Descripción"), "Cooks");
    await ui.click(dialog.getByRole("button", { name: "Crear rol" }));

    await waitFor(() => expect(services.roles.createRoleService).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("filtra los permisos del formulario con la búsqueda", async () => {
    const ui = renderPage();
    const dialog = await openCreate(ui);
    await dialog.findByRole("checkbox", { name: /user:read/ });

    await ui.type(dialog.getByLabelText("Buscar permisos"), "orders");

    expect(dialog.getByRole("checkbox", { name: /order:read/ })).toBeInTheDocument();
    expect(dialog.queryByRole("checkbox", { name: /user:read/ })).not.toBeInTheDocument();
  });
});

describe("RolesPage: editar (level e isDefault no se pueden cambiar)", () => {
  const openEdit = async (ui: ReturnType<typeof userEvent.setup>, name = "ROLE_ADMIN") => {
    await ui.click(await screen.findByRole("button", { name: `Editar ${name}` }));
    return within(await screen.findByRole("dialog"));
  };

  it("muestra el nivel y el rol por defecto de solo lectura, con su explicación, y no como campos", async () => {
    const ui = renderPage();
    const dialog = await openEdit(ui, "ROLE_USER");

    expect(dialog.getByText("Editar rol")).toBeInTheDocument();
    expect(dialog.getByText("Nivel 8")).toBeInTheDocument();
    expect(dialog.getByText("Rol por defecto")).toBeInTheDocument();
    expect(dialog.getByText(/después no se pueden cambiar: el backend rechaza el cambio/)).toBeInTheDocument();
    expect(dialog.queryByLabelText("Nivel")).not.toBeInTheDocument();
    expect(dialog.queryByRole("switch")).not.toBeInTheDocument();
    expect(dialog.queryByRole("spinbutton")).not.toBeInTheDocument();
  });

  it("abre con los datos del rol y sus permisos marcados", async () => {
    const ui = renderPage();
    const dialog = await openEdit(ui);

    expect(dialog.getByLabelText("Nombre")).toHaveValue("ROLE_ADMIN");
    expect(dialog.getByLabelText("Descripción")).toHaveValue("Restaurant administrator");
    expect(await dialog.findByRole("checkbox", { name: /user:read/ })).toBeChecked();
    expect(dialog.getByRole("checkbox", { name: /user:update/ })).toBeChecked();
    expect(dialog.getByRole("checkbox", { name: /order:read/ })).not.toBeChecked();
    expect(dialog.getByText("2 de 3 marcados")).toBeInTheDocument();
    expect(dialog.getByText(/reemplazan a los que tiene el rol/)).toBeInTheDocument();
  });

  it("guarda con PUT solo name, description y permissionIds: sin level ni isDefault", async () => {
    const ui = renderPage();
    const dialog = await openEdit(ui);

    await ui.click(await dialog.findByRole("checkbox", { name: /user:update/ }));
    await ui.click(dialog.getByRole("checkbox", { name: /order:read/ }));
    await ui.click(dialog.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(services.roles.updateRoleService).toHaveBeenCalledTimes(1));
    const payload = services.roles.updateRoleService.mock.calls[0][0];
    expect(payload).toEqual({
      id: "role-admin",
      name: "ROLE_ADMIN",
      description: "Restaurant administrator",
      permissionIds: ["perm-user-read", "perm-order-read"],
    });
    expect(payload).not.toHaveProperty("level");
    expect(payload).not.toHaveProperty("isDefault");
    expect(services.roles.createRoleService).not.toHaveBeenCalled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Rol actualizado"));
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("'Quitar todos' deja el rol sin permisos: manda la lista vacía", async () => {
    const ui = renderPage();
    const dialog = await openEdit(ui);

    await ui.click(await dialog.findByRole("button", { name: "Quitar todos" }));
    expect(dialog.getByText("0 de 3 marcados")).toBeInTheDocument();
    await ui.click(dialog.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(services.roles.updateRoleService).toHaveBeenCalledTimes(1));
    expect(services.roles.updateRoleService.mock.calls[0][0]).toHaveProperty("permissionIds", []);
  });

  it("al renombrar avisa que el backend busca algunos roles por su nombre", async () => {
    const ui = renderPage();
    const dialog = await openEdit(ui);

    expect(dialog.queryByText(/busca algunos roles por su nombre/)).not.toBeInTheDocument();
    await ui.type(dialog.getByLabelText("Nombre"), "_2");

    expect(await dialog.findByText(/busca algunos roles por su nombre/)).toBeInTheDocument();
  });

  it("si el backend rechaza el cambio el diálogo sigue abierto y la pantalla no suma un toast", async () => {
    services.roles.updateRoleService.mockRejectedValueOnce(makeAxiosError(400, "Role 'ROLE_HOST' already exists"));
    const ui = renderPage();
    const dialog = await openEdit(ui);

    await ui.click(dialog.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(services.roles.updateRoleService).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("RolesPage: eliminar", () => {
  const openDelete = async (ui: ReturnType<typeof userEvent.setup>, name: string) => {
    await ui.click(await screen.findByRole("button", { name: `Eliminar ${name}` }));
    return within(await screen.findByRole("alertdialog"));
  };

  it("un rol sin permisos se elimina con DELETE y un solo toast", async () => {
    const ui = renderPage();
    const dialog = await openDelete(ui, "ROLE_HOST");

    expect(dialog.getByText(/tampoco elimina un rol que algún usuario tenga asignado/)).toBeInTheDocument();
    await ui.click(dialog.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(services.roles.deleteRoleService).toHaveBeenCalledWith("role-host"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Rol eliminado");
  });

  it("un rol que todavía otorga permisos avisa de antemano que el backend no lo va a eliminar", async () => {
    const ui = renderPage();
    const dialog = await openDelete(ui, "ROLE_ADMIN");

    expect(dialog.getByRole("alert")).toHaveTextContent(
      /todavía otorga 2 permisos y el backend no elimina un rol que los tenga/
    );
    expect(dialog.getByRole("alert")).toHaveTextContent(/desmarca todos los permisos/);
  });

  // El backend responde 409 "Data integrity violation": no dice que hay que quitarle los permisos primero.
  it("si el backend responde 409 explica en español qué hacer, con un solo toast, y el diálogo sigue abierto", async () => {
    services.roles.deleteRoleService.mockRejectedValueOnce(makeAxiosError(409, "Data integrity violation"));
    const ui = renderPage();
    const dialog = await openDelete(ui, "ROLE_ADMIN");

    await ui.click(dialog.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith(
      "No se puede eliminar el rol: todavía otorga permisos. Edítalo, desmarca todos los permisos y guarda; después podrás eliminarlo."
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("si hay usuarios con el rol (400) lo dice en español", async () => {
    services.roles.deleteRoleService.mockRejectedValueOnce(
      makeAxiosError(400, "Cannot delete the role because it is assigned to users")
    );
    const ui = renderPage();
    const dialog = await openDelete(ui, "ROLE_HOST");

    await ui.click(dialog.getByRole("button", { name: "Eliminar" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("No se puede eliminar el rol: hay usuarios que lo tienen asignado.")
    );
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});
