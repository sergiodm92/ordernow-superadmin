import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

// Se mockea el cliente HTTP (no el servicio) para ver el cuerpo que sale de verdad.
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@/config/api.axios", () => ({ default: api }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { ChangeRoleDialog } from "@/modules/admin/components/users/ChangeRoleDialog";
import { USERS_QUERY_KEY } from "@/modules/admin/hooks/useUsers";
import type { AdminUser } from "@/modules/admin/types/user";
import { roleNamed } from "../../../../helpers/auth";
import { makeAxiosError } from "../../../../helpers/rbac";
import { makeAdminUser } from "../../../../helpers/users";

const mozo = makeAdminUser({
  id: "u-beto",
  firstName: "Beto",
  lastName: "Pérez",
  email: "beto@example.com",
  roles: [{ ...roleNamed("ROLE_WAITER"), id: "role-waiter" }],
});

const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

const renderDialog = (target: AdminUser = mozo, onOpenChange = vi.fn()) => {
  const client = makeClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const ui = userEvent.setup();
  const tree = (open: boolean) => (
    <QueryClientProvider client={client}>
      <ChangeRoleDialog user={target} open={open} onOpenChange={onOpenChange} />
    </QueryClientProvider>
  );
  const { rerender } = render(tree(true));
  return { ui, onOpenChange, invalidate, setOpen: (open: boolean) => rerender(tree(open)) };
};

const save = (ui: ReturnType<typeof userEvent.setup>) => ui.click(screen.getByRole("button", { name: "Guardar rol" }));
const radio = (name: string) => screen.getByRole("radio", { name });

beforeEach(() => {
  vi.clearAllMocks();
  api.put.mockResolvedValue({ data: { success: true, message: "", data: {} } });
});

describe("ChangeRoleDialog: qué muestra", () => {
  it("dice a quién se le cambia el rol: nombre, email y rol actual", () => {
    renderDialog();

    const dialog = screen.getByRole("dialog", { name: "Cambiar rol" });
    expect(within(dialog).getByText("Beto Pérez")).toBeInTheDocument();
    expect(within(dialog).getByText(/beto@example\.com/)).toBeInTheDocument();
    expect(within(dialog).getByText("Rol actual:")).toBeInTheDocument();
    // El rol actual aparece en la ficha y como opción del grupo
    expect(within(dialog).getAllByText("Mozo")).toHaveLength(2);
  });

  it("ofrece los cuatro roles del personal en español, cada uno con una línea que lo explica", () => {
    renderDialog();

    const group = screen.getByRole("radiogroup", { name: "Nuevo rol" });
    expect(within(group).getAllByRole("radio")).toHaveLength(4);
    expect(radio("Mozo")).toHaveAccessibleDescription("Atiende las mesas del salón y toma los pedidos.");
    expect(radio("Cajero")).toHaveAccessibleDescription("Cobra las cuentas y se encarga de la caja.");
    expect(radio("Cocina")).toHaveAccessibleDescription("Prepara los pedidos que llegan a su sector.");
    expect(radio("Repartidor")).toHaveAccessibleDescription("Entrega los pedidos a domicilio.");
    // Solo los roles del personal: ni dueños, ni clientes, ni superadmin
    expect(screen.queryByRole("radio", { name: /admin|dueño|cliente/i })).not.toBeInTheDocument();
  });

  it("avisa que también cambia el puesto y el sector del empleado", () => {
    renderDialog();

    expect(screen.getByText("También cambia el puesto y el sector del empleado en su local.")).toBeInTheDocument();
  });

  it("abre con el rol actual elegido y Guardar rol deshabilitado hasta que elija otro", async () => {
    const { ui } = renderDialog();

    expect(radio("Mozo")).toBeChecked();
    expect(radio("Cajero")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled();

    await ui.click(radio("Cajero"));
    expect(radio("Cajero")).toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeEnabled();

    // Volver al rol que ya tiene no es un cambio
    await ui.click(radio("Mozo"));
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled();
  });

  it("al reabrir vuelve al rol actual (no queda lo que se eligió antes de cerrar)", async () => {
    const { ui, setOpen } = renderDialog();
    await ui.click(radio("Repartidor"));

    setOpen(false);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    setOpen(true);

    expect(await screen.findByRole("radio", { name: "Mozo" })).toBeChecked();
    expect(radio("Repartidor")).not.toBeChecked();
  });

  it("una cuenta con más de un rol de personal no trae ninguno elegido y avisa que queda con uno solo", async () => {
    const both = makeAdminUser({
      roles: [
        { ...roleNamed("ROLE_WAITER"), id: "r1" },
        { ...roleNamed("ROLE_CASHIER"), id: "r2" },
      ],
    });
    const { ui } = renderDialog(both);

    expect(screen.getByText("Roles actuales:")).toBeInTheDocument();
    expect(screen.getByText(/queda solo con el que elijas/)).toBeInTheDocument();
    for (const name of ["Mozo", "Cajero", "Cocina", "Repartidor"]) expect(radio(name)).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled();

    // Elegir uno de los que ya tiene sí es un cambio: deja solo ese
    await ui.click(radio("Cajero"));
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeEnabled();
  });
});

describe("ChangeRoleDialog: qué se manda", () => {
  it("manda exactamente { role } a PUT /users/{id}/staff, avisa una vez, cierra y refresca la lista", async () => {
    const { ui, onOpenChange, invalidate } = renderDialog();

    await ui.click(radio("Cajero"));
    await save(ui);

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    const [url, body, config] = api.put.mock.calls[0];
    expect(url).toBe("/users/u-beto/staff");
    expect(body).toStrictEqual({ role: "ROLE_CASHIER" });
    // El diálogo muestra su propio mensaje: el cliente compartido no debe sumar otro aviso
    expect(config).toStrictEqual({ skipErrorToast: true });

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Rol actualizado");
    expect(toast.error).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [USERS_QUERY_KEY] });
  });

  it.each([
    ["Mozo", "Cocina", "ROLE_TICKET_HANDLER"],
    ["Mozo", "Repartidor", "ROLE_DELIVERY"],
  ])("de %s a %s manda %s", async (_from, to, role) => {
    const { ui } = renderDialog();

    await ui.click(radio(to));
    await save(ui);

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put.mock.calls[0][1]).toStrictEqual({ role });
  });

  it("no manda nada si el rol elegido es el que ya tiene, ni enviando el formulario a mano", async () => {
    const { ui } = renderDialog();

    await ui.click(radio("Mozo"));
    fireEvent.submit(screen.getByRole("dialog").querySelector("form") as HTMLFormElement);

    expect(api.put).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("mientras guarda deshabilita los botones y muestra el estado de carga", async () => {
    let finish: (value: unknown) => void = () => {};
    api.put.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { ui } = renderDialog();

    await ui.click(radio("Cocina"));
    await save(ui);

    await waitFor(() => expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled());
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(radio("Cajero")).toBeDisabled();

    finish({ data: { success: true, message: "", data: {} } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Rol actualizado"));
  });
});

describe("ChangeRoleDialog: cuando el backend rechaza el cambio", () => {
  const refuse = async (error: unknown) => {
    api.put.mockRejectedValue(error);
    const view = renderDialog();
    await view.ui.click(radio("Cajero"));
    await save(view.ui);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    return view;
  };

  it("403: dice que no tiene permiso, una sola vez, y deja el diálogo abierto para reintentar", async () => {
    const { onOpenChange } = await refuse(makeAxiosError(403, "You cannot grant these roles: ROLE_CASHIER"));

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("No tienes permiso para cambiar este rol.");
    expect(toast.success).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Cambiar rol" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeEnabled();
  });

  it.each([400, 409])("%i: explica que el cambio es solo para cuentas del personal", async (status) => {
    const { onOpenChange } = await refuse(makeAxiosError(status, "User is not a staff account"));

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(
      "Solo se puede cambiar el rol de las cuentas del personal: mozo, cajero, cocina o repartidor."
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("404: dice que el usuario ya no existe, cierra el diálogo y refresca la lista", async () => {
    api.put.mockRejectedValue(makeAxiosError(404, "User not found"));
    const { ui, onOpenChange, invalidate } = renderDialog();

    await ui.click(radio("Cajero"));
    await save(ui);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Este usuario ya no existe. La lista se actualizó.");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [USERS_QUERY_KEY] });
  });

  it("sin respuesta del servidor: habla de la conexión", async () => {
    await refuse(new AxiosError("Network Error", "ERR_NETWORK"));

    expect(toast.error).toHaveBeenCalledWith("No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.");
  });

  it("cualquier otro error: mensaje genérico en español, sin el texto en inglés del backend", async () => {
    await refuse(makeAxiosError(500, "Internal server error"));

    expect(toast.error).toHaveBeenCalledWith("No se pudo cambiar el rol. Intenta nuevamente.");
  });
});

describe("ChangeRoleDialog: elige el diálogo según la cuenta", () => {
  const owner = makeAdminUser({
    id: "u-dueno",
    firstName: "Dora",
    lastName: "Núñez",
    email: "dora@example.com",
    roles: [{ ...roleNamed("ROLE_ADMIN"), id: "role-admin" }],
  });

  it("un dueño (ROLE_ADMIN solo) abre el diálogo de dueños y guarda por el endpoint de dueños", async () => {
    api.get.mockResolvedValue({ data: { success: true, message: "", data: [] } });
    const { ui } = renderDialog(owner);

    expect(within(screen.getByRole("radiogroup", { name: "Nuevo rol" })).getAllByRole("radio")).toHaveLength(2);
    expect(radio("Administrador")).toBeChecked();
    expect(screen.queryByRole("radio", { name: "Mozo" })).not.toBeInTheDocument();

    await ui.click(radio("Multiadministrador"));
    await save(ui);

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put.mock.calls[0][0]).toBe("/users/u-dueno/admin-role");
    expect(api.put.mock.calls[0][1]).toStrictEqual({ role: "ROLE_MULTI_ADMIN" });
  });

  it("una cuenta del personal sigue en el diálogo del personal y no toca el overview de establecimientos", () => {
    renderDialog(mozo);

    expect(within(screen.getByRole("radiogroup", { name: "Nuevo rol" })).getAllByRole("radio")).toHaveLength(4);
    expect(api.get).not.toHaveBeenCalled();
  });
});
