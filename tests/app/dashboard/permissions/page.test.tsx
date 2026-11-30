import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getPermissionsService: vi.fn(),
  createPermissionService: vi.fn(),
  updatePermissionService: vi.fn(),
  deletePermissionService: vi.fn(),
}));
vi.mock("@/modules/admin/services/permissionService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import PermissionsPage from "@/app/(dashboard)/dashboard/permissions/page";
import { makeAxiosError, makePermission } from "../../../helpers/rbac";

const userRead = makePermission();
const userUpdate = makePermission({ id: "perm-user-update", name: "user:update", description: "Update users" });
const orderRead = makePermission({ id: "perm-order-read", name: "order:read", description: "Read orders" });

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PermissionsPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  service.getPermissionsService.mockResolvedValue([userRead, userUpdate, orderRead]);
  service.createPermissionService.mockResolvedValue(makePermission({ id: "new" }));
  service.updatePermissionService.mockResolvedValue(userRead);
  service.deletePermissionService.mockResolvedValue(undefined);
});

describe("PermissionsPage: listado", () => {
  it("dibuja el encabezado, la acción 'Nuevo permiso' arriba y las filas con acciones de ícono con nombre accesible", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Permisos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo permiso" })).toBeInTheDocument();
    expect(await screen.findByText("user:read")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Permiso" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar user:read" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar order:read" })).toBeInTheDocument();
    expect(screen.getByText("3 permisos en total")).toBeInTheDocument();
  });

  it("ordena por nombre, así los permisos de una misma característica quedan juntos", async () => {
    renderPage();

    await screen.findByText("user:read");
    const names = screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[1].textContent);
    expect(names).toEqual(["order:read", "user:read", "user:update"]);
  });

  it("la búsqueda filtra por nombre o descripción", async () => {
    const ui = renderPage();
    await screen.findByText("user:read");

    await ui.type(screen.getByPlaceholderText("Buscar permisos..."), "orders");

    expect(screen.getByText("order:read")).toBeInTheDocument();
    expect(screen.queryByText("user:read")).not.toBeInTheDocument();
    expect(screen.getByText("1 permiso con este filtro")).toBeInTheDocument();
  });

  it("sin coincidencias muestra un estado vacío de búsqueda", async () => {
    const ui = renderPage();
    await screen.findByText("user:read");

    await ui.type(screen.getByPlaceholderText("Buscar permisos..."), "zzz");

    expect(screen.getByText("Ningún permiso coincide con la búsqueda o el filtro.")).toBeInTheDocument();
  });

  it("sin permisos muestra un estado vacío con la acción de crear", async () => {
    service.getPermissionsService.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("Todavía no hay permisos creados.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Nuevo permiso" })).toHaveLength(2);
  });

  it("si la carga falla muestra el error con Reintentar, y reintenta", async () => {
    service.getPermissionsService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los permisos.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("user:read")).toBeInTheDocument();
  });

  it("mientras carga muestra filas de esqueleto (la tabla queda ocupada)", () => {
    service.getPermissionsService.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  });
});

describe("PermissionsPage: editar (antes el botón no hacía nada)", () => {
  const openEdit = async (ui: ReturnType<typeof userEvent.setup>, name = "user:read") => {
    await ui.click(await screen.findByRole("button", { name: `Editar ${name}` }));
    return within(await screen.findByRole("dialog"));
  };

  it("abre el diálogo con los datos del permiso y guarda con PUT (id, name y description)", async () => {
    const ui = renderPage();
    const dialog = await openEdit(ui);

    expect(dialog.getByText("Editar permiso")).toBeInTheDocument();
    expect(dialog.getByLabelText("Nombre")).toHaveValue("user:read");
    expect(dialog.getByLabelText("Descripción")).toHaveValue("Read users");

    await ui.clear(dialog.getByLabelText("Descripción"));
    await ui.type(dialog.getByLabelText("Descripción"), "Read every user");
    await ui.click(dialog.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(service.updatePermissionService).toHaveBeenCalledTimes(1));
    expect(service.updatePermissionService).toHaveBeenCalledWith({
      id: "perm-user-read",
      name: "user:read",
      description: "Read every user",
    });
    expect(service.createPermissionService).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("un éxito produce un solo toast", async () => {
    const ui = renderPage();
    const dialog = await openEdit(ui);

    await ui.click(dialog.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith("Permiso actualizado");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("si el guardado falla el diálogo sigue abierto y la pantalla no suma un toast (lo muestra el interceptor)", async () => {
    service.updatePermissionService.mockRejectedValueOnce(makeAxiosError(400, "Permission 'a:b' already exists"));
    const ui = renderPage();
    const dialog = await openEdit(ui);

    await ui.click(dialog.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(service.updatePermissionService).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("al renombrar avisa que las rutas que exigen el nombre viejo quedan sin acceso", async () => {
    const ui = renderPage();
    const dialog = await openEdit(ui);

    expect(dialog.queryByText(/Renombrar un permiso/)).not.toBeInTheDocument();
    await ui.type(dialog.getByLabelText("Nombre"), "2");

    expect(await dialog.findByText(/Renombrar un permiso que el backend ya revisa/)).toBeInTheDocument();
  });

  it("no guarda un nombre o una descripción vacíos", async () => {
    const ui = renderPage();
    const dialog = await openEdit(ui);

    await ui.clear(dialog.getByLabelText("Nombre"));
    await ui.clear(dialog.getByLabelText("Descripción"));
    await ui.click(dialog.getByRole("button", { name: "Guardar cambios" }));

    expect(await dialog.findByText("El nombre es requerido")).toBeInTheDocument();
    expect(dialog.getByText("La descripción es requerida")).toBeInTheDocument();
    expect(service.updatePermissionService).not.toHaveBeenCalled();
  });

  it("editar otro permiso después muestra los datos del nuevo, no los del anterior", async () => {
    const ui = renderPage();
    let dialog = await openEdit(ui);
    await ui.click(dialog.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    dialog = await openEdit(ui, "order:read");

    expect(dialog.getByLabelText("Nombre")).toHaveValue("order:read");
  });
});

describe("PermissionsPage: crear", () => {
  it("'Nuevo permiso' abre el diálogo vacío y crea con POST", async () => {
    const ui = renderPage();
    await screen.findByText("user:read");

    await ui.click(screen.getByRole("button", { name: "Nuevo permiso" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText("Nombre")).toHaveValue("");

    await ui.type(dialog.getByLabelText("Nombre"), "report:export");
    await ui.type(dialog.getByLabelText("Descripción"), "Export reports");
    await ui.click(dialog.getByRole("button", { name: "Crear permiso" }));

    await waitFor(() => expect(service.createPermissionService).toHaveBeenCalledTimes(1));
    expect(service.createPermissionService).toHaveBeenCalledWith({ name: "report:export", description: "Export reports" });
    expect(service.updatePermissionService).not.toHaveBeenCalled();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Permiso creado"));
  });

  it("después de editar, 'Nuevo permiso' no arrastra los datos del permiso editado", async () => {
    const ui = renderPage();
    await ui.click(await screen.findByRole("button", { name: "Editar user:read" }));
    await ui.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await ui.click(screen.getByRole("button", { name: "Nuevo permiso" }));

    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Nuevo permiso", { selector: "h2" })).toBeInTheDocument();
    expect(dialog.getByLabelText("Nombre")).toHaveValue("");
  });
});

describe("PermissionsPage: eliminar", () => {
  const openDelete = async (ui: ReturnType<typeof userEvent.setup>, name = "user:read") => {
    await ui.click(await screen.findByRole("button", { name: `Eliminar ${name}` }));
    return within(await screen.findByRole("alertdialog"));
  };

  it("pide confirmación, avisa que un rol que lo otorga lo impide, y elimina con DELETE", async () => {
    const ui = renderPage();
    const dialog = await openDelete(ui);

    expect(dialog.getByText("Se eliminará el permiso user:read. Esta acción no se puede deshacer.")).toBeInTheDocument();
    expect(dialog.getByText(/no deja eliminar un permiso mientras algún rol lo otorgue/)).toBeInTheDocument();
    expect(service.deletePermissionService).not.toHaveBeenCalled();

    await ui.click(dialog.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(service.deletePermissionService).toHaveBeenCalledWith("perm-user-read"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Permiso eliminado");
  });

  it("cancelar no elimina nada", async () => {
    const ui = renderPage();
    const dialog = await openDelete(ui);

    await ui.click(dialog.getByRole("button", { name: "Cancelar" }));

    expect(service.deletePermissionService).not.toHaveBeenCalled();
  });

  // El backend responde 409 "Data integrity violation" cuando algún rol todavía otorga el permiso.
  it("si un rol todavía lo otorga (409) explica qué hacer, con un solo toast, y el diálogo sigue abierto", async () => {
    service.deletePermissionService.mockRejectedValueOnce(makeAxiosError(409, "Data integrity violation"));
    const ui = renderPage();
    const dialog = await openDelete(ui);

    await ui.click(dialog.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/algún rol todavía lo otorga.*desde Roles/));
    expect(toast.error).not.toHaveBeenCalledWith("Data integrity violation");
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});
