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

import { ChangeOwnerRoleDialog } from "@/modules/admin/components/users/ChangeOwnerRoleDialog";
import { ESTABLISHMENTS_QUERY_KEY } from "@/modules/admin/hooks/useEstablishmentsList";
import { USERS_QUERY_KEY } from "@/modules/admin/hooks/useUsers";
import type { AdminUser } from "@/modules/admin/types/user";
import { roleNamed } from "../../../../helpers/auth";
import { makeOverview, makeOverviewOwner } from "../../../../helpers/establishments";
import { makeAxiosError, makeCodedAxiosError } from "../../../../helpers/rbac";
import { makeAdminUser } from "../../../../helpers/users";

const ownerOf = (roleName: "ROLE_ADMIN" | "ROLE_MULTI_ADMIN"): AdminUser =>
  makeAdminUser({
    id: "u-dueno",
    firstName: "Dora",
    lastName: "Núñez",
    email: "dora@example.com",
    roles: [{ ...roleNamed(roleName), id: `role-${roleName}` }],
  });

const admin = ownerOf("ROLE_ADMIN");
const multiAdmin = ownerOf("ROLE_MULTI_ADMIN");

/** The overview (GET /establishments/overview) with `count` establishments owned by `ownerId`, plus one of someone else. */
const overviewOf = (ownerId: string, count: number) => [
  ...Array.from({ length: count }, (_, index) =>
    makeOverview({ id: index + 1, name: `Local ${index + 1}`, owner: makeOverviewOwner({ id: ownerId }) })
  ),
  makeOverview({ id: 99, name: "Ajeno", owner: makeOverviewOwner({ id: "someone-else" }) }),
];
const answerOverview = (rows: unknown[]) => api.get.mockResolvedValue({ data: { success: true, message: "", data: rows } });

const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

const renderDialog = (target: AdminUser = admin, onOpenChange = vi.fn(), open = true) => {
  const client = makeClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const ui = userEvent.setup();
  const tree = (isOpen: boolean) => (
    <QueryClientProvider client={client}>
      <ChangeOwnerRoleDialog user={target} open={isOpen} onOpenChange={onOpenChange} />
    </QueryClientProvider>
  );
  const { rerender } = render(tree(open));
  return { ui, onOpenChange, invalidate, client, setOpen: (isOpen: boolean) => rerender(tree(isOpen)) };
};

const save = (ui: ReturnType<typeof userEvent.setup>) => ui.click(screen.getByRole("button", { name: "Guardar rol" }));
const radio = (name: string) => screen.getByRole("radio", { name });

beforeEach(() => {
  vi.clearAllMocks();
  api.put.mockResolvedValue({ data: { success: true, message: "", data: {} } });
  answerOverview(overviewOf("u-dueno", 1));
});

describe("ChangeOwnerRoleDialog: qué muestra", () => {
  it("dice a quién se le cambia el rol: nombre, email y rol actual", () => {
    renderDialog();

    const dialog = screen.getByRole("dialog", { name: "Cambiar rol" });
    expect(within(dialog).getByText("Dora Núñez")).toBeInTheDocument();
    expect(within(dialog).getByText(/dora@example\.com/)).toBeInTheDocument();
    expect(within(dialog).getByText("Rol actual:")).toBeInTheDocument();
    // El rol actual aparece en la ficha y como opción del grupo
    expect(within(dialog).getAllByText("Administrador")).toHaveLength(2);
  });

  it("ofrece Administrador y Multiadministrador en español, cada uno con una línea que lo explica", () => {
    renderDialog();

    const group = screen.getByRole("radiogroup", { name: "Nuevo rol" });
    expect(within(group).getAllByRole("radio")).toHaveLength(2);
    expect(radio("Administrador")).toHaveAccessibleDescription("Administra su restaurante.");
    expect(radio("Multiadministrador")).toHaveAccessibleDescription(
      "Administra varios restaurantes y usa el panel multirestaurante."
    );
    // Solo los dos roles de dueño: ni personal, ni clientes, ni superadmin
    expect(screen.queryByRole("radio", { name: /mozo|cajero|cocina|repartidor|cliente|super/i })).not.toBeInTheDocument();
  });

  it("avisa que el cambio se aplica en la próxima solicitud de la cuenta y que no toca sus establecimientos", () => {
    renderDialog();

    expect(
      screen.getByText("El cambio se aplica en la próxima solicitud de la cuenta. No modifica los establecimientos que tiene el dueño.")
    ).toBeInTheDocument();
  });

  it("abre con el rol actual elegido y Guardar rol deshabilitado hasta que elija otro", async () => {
    const { ui } = renderDialog();

    expect(radio("Administrador")).toBeChecked();
    expect(radio("Multiadministrador")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled();

    await ui.click(radio("Multiadministrador"));
    expect(radio("Multiadministrador")).toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeEnabled();

    // Volver al rol que ya tiene no es un cambio
    await ui.click(radio("Administrador"));
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled();
  });

  it("un multiadministrador abre con Multiadministrador elegido", () => {
    renderDialog(multiAdmin);

    expect(radio("Multiadministrador")).toBeChecked();
    expect(radio("Administrador")).not.toBeChecked();
  });

  it("al reabrirlo vuelve a empezar desde el rol actual, sin la elección anterior", async () => {
    const { ui, setOpen } = renderDialog();

    await ui.click(radio("Multiadministrador"));
    setOpen(false);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    setOpen(true);

    expect(radio("Administrador")).toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled();
  });
});

describe("ChangeOwnerRoleDialog: guardar", () => {
  it("manda exactamente { role: 'ROLE_MULTI_ADMIN' } al endpoint del dueño, avisa una vez y cierra", async () => {
    const { ui, onOpenChange, invalidate } = renderDialog(admin);

    await ui.click(radio("Multiadministrador"));
    await save(ui);

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    const [url, body, config] = api.put.mock.calls[0];
    expect(url).toBe("/users/u-dueno/admin-role");
    expect(body).toStrictEqual({ role: "ROLE_MULTI_ADMIN" });
    // El diálogo muestra su propio mensaje: el cliente compartido no debe sumar otro aviso
    expect(config).toStrictEqual({ skipErrorToast: true });

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Rol actualizado");
    expect(toast.error).not.toHaveBeenCalled();
    // Refresca la lista de usuarios y el overview de establecimientos (de ahí sale la cantidad)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [USERS_QUERY_KEY] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [ESTABLISHMENTS_QUERY_KEY, "overview"] });
  });

  it("un multiadministrador con un solo establecimiento puede pasar a Administrador y manda { role: 'ROLE_ADMIN' }", async () => {
    answerOverview(overviewOf("u-dueno", 1));
    const { ui } = renderDialog(multiAdmin);
    await waitFor(() => expect(api.get).toHaveBeenCalled());

    await ui.click(radio("Administrador"));
    await save(ui);

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put.mock.calls[0][1]).toStrictEqual({ role: "ROLE_ADMIN" });
  });

  it("no manda nada si el rol elegido es el que ya tiene, ni enviando el formulario a mano", async () => {
    const { ui } = renderDialog();

    await ui.click(radio("Administrador"));
    fireEvent.submit(screen.getByRole("dialog").querySelector("form") as HTMLFormElement);

    expect(api.put).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("mientras guarda deshabilita los botones y las opciones", async () => {
    let finish: (value: unknown) => void = () => {};
    api.put.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { ui } = renderDialog();

    await ui.click(radio("Multiadministrador"));
    await save(ui);

    await waitFor(() => expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled());
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(radio("Administrador")).toBeDisabled();

    finish({ data: { success: true, message: "", data: {} } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Rol actualizado"));
  });
});

describe("ChangeOwnerRoleDialog: dueño con varios establecimientos", () => {
  it("Administrador queda deshabilitado con su explicación y el rol actual sigue elegido", async () => {
    answerOverview(overviewOf("u-dueno", 3));
    const { ui } = renderDialog(multiAdmin);

    await waitFor(() => expect(radio("Administrador")).toBeDisabled());
    expect(radio("Administrador")).toHaveAccessibleDescription(
      /Este dueño tiene 3 establecimientos; para bajarlo a Administrador primero tendría que quedar con uno solo\./
    );
    expect(screen.getByText(/Este dueño tiene 3 establecimientos/)).toBeInTheDocument();
    expect(radio("Multiadministrador")).toBeEnabled();
    expect(radio("Multiadministrador")).toBeChecked();

    // No se puede elegir ni con un clic, ni mandando el formulario
    await ui.click(radio("Administrador"));
    expect(radio("Administrador")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("dialog").querySelector("form") as HTMLFormElement);
    expect(api.put).not.toHaveBeenCalled();
  });

  it("cuenta solo los establecimientos de este dueño: los de otros no bloquean nada", async () => {
    answerOverview([...overviewOf("u-dueno", 1), ...overviewOf("someone-else", 4)]);
    renderDialog(multiAdmin);

    await waitFor(() => expect(api.get).toHaveBeenCalled());
    await waitFor(() => expect(radio("Administrador")).toBeEnabled());
    expect(screen.queryByText(/Este dueño tiene/)).not.toBeInTheDocument();
  });

  it("un Administrador con varios establecimientos igual puede pasar a Multiadministrador (siempre se permite)", async () => {
    answerOverview(overviewOf("u-dueno", 2));
    const { ui } = renderDialog(admin);
    await waitFor(() => expect(api.get).toHaveBeenCalled());

    expect(radio("Administrador")).toBeEnabled();
    await ui.click(radio("Multiadministrador"));
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeEnabled();
  });

  it("mientras el overview carga no bloquea nada: el 409 del backend es la red de seguridad", async () => {
    api.get.mockReturnValue(new Promise(() => {}));
    const { ui } = renderDialog(multiAdmin);

    expect(radio("Administrador")).toBeEnabled();
    await ui.click(radio("Administrador"));
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeEnabled();
  });

  it("si el overview falla tampoco bloquea nada", async () => {
    api.get.mockRejectedValue(makeAxiosError(500, "boom"));
    renderDialog(multiAdmin);

    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(radio("Administrador")).toBeEnabled();
    expect(screen.queryByText(/Este dueño tiene/)).not.toBeInTheDocument();
  });

  it("no pide el overview mientras el diálogo está cerrado, y lo pide al abrirse", async () => {
    const { setOpen } = renderDialog(multiAdmin, vi.fn(), false);

    expect(api.get).not.toHaveBeenCalled();
    setOpen(true);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/establishments/overview"));
  });
});

describe("ChangeOwnerRoleDialog: cuando el backend rechaza el cambio", () => {
  const refuse = async (error: unknown, target: AdminUser = admin, to = "Multiadministrador") => {
    api.put.mockRejectedValue(error);
    const view = renderDialog(target);
    await view.ui.click(radio(to));
    await save(view.ui);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    return view;
  };

  it("409 OWNER_HAS_SEVERAL_ESTABLISHMENTS: dice cuántos tiene (del context), una sola vez, y deja el diálogo abierto", async () => {
    const { onOpenChange } = await refuse(
      makeCodedAxiosError(409, "OWNER_HAS_SEVERAL_ESTABLISHMENTS", "This owner has 3 establishments", { ownedEstablishments: 3 }),
      multiAdmin,
      "Administrador"
    );

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(
      "Este dueño tiene 3 establecimientos; para bajarlo a Administrador primero tendría que quedar con uno solo."
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Cambiar rol" })).toBeInTheDocument();
  });

  it("409 sin la cantidad en el context: igual lo explica, sin inventar un número", async () => {
    await refuse(makeCodedAxiosError(409, "OWNER_HAS_SEVERAL_ESTABLISHMENTS", "This owner has several"), multiAdmin, "Administrador");

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(
      "Este dueño tiene más de un establecimiento; para bajarlo a Administrador primero tendría que quedar con uno solo."
    );
  });

  it("después del 409 el overview se refresca: Administrador queda deshabilitado y vuelve el rol actual", async () => {
    // El overview no sabía que tenía varios (decía uno); el 409 lo desmiente y el refresco trae la cantidad real
    answerOverview(overviewOf("u-dueno", 1));
    api.put.mockRejectedValue(
      makeCodedAxiosError(409, "OWNER_HAS_SEVERAL_ESTABLISHMENTS", "This owner has 3 establishments", { ownedEstablishments: 3 })
    );
    const { ui } = renderDialog(multiAdmin);
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));

    await ui.click(radio("Administrador"));
    answerOverview(overviewOf("u-dueno", 3));
    await save(ui);

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(radio("Administrador")).toBeDisabled());
    expect(api.get.mock.calls.length).toBeGreaterThan(1);
    expect(radio("Multiadministrador")).toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeDisabled();
  });

  it("403: dice que no tiene permiso, una sola vez, y deja el diálogo abierto para reintentar", async () => {
    const { onOpenChange } = await refuse(makeAxiosError(403, "You cannot change your own role"));

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("No tienes permiso para cambiar este rol.");
    expect(toast.success).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Guardar rol" })).toBeEnabled();
  });

  it("400: explica que aquí solo se cambia el rol de las cuentas de dueños", async () => {
    const { onOpenChange } = await refuse(makeAxiosError(400, "User is not an owner account"));

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(
      "Solo se puede cambiar aquí el rol de las cuentas de dueños: Administrador o Multiadministrador."
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("409 con otro código no es el del dueño con varios locales: mensaje genérico", async () => {
    await refuse(makeCodedAxiosError(409, "SOMETHING_ELSE", "Conflict"));

    expect(toast.error).toHaveBeenCalledWith("No se pudo cambiar el rol. Intenta nuevamente.");
  });

  it("404: dice que el usuario ya no existe, cierra el diálogo y refresca la lista", async () => {
    api.put.mockRejectedValue(makeAxiosError(404, "User not found"));
    const { ui, onOpenChange, invalidate } = renderDialog();

    await ui.click(radio("Multiadministrador"));
    await save(ui);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Este usuario ya no existe. La lista se actualizó.");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [USERS_QUERY_KEY] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [ESTABLISHMENTS_QUERY_KEY, "overview"] });
  });

  it("sin respuesta del servidor: habla de la conexión", async () => {
    await refuse(new AxiosError("Network Error", "ERR_NETWORK"));

    expect(toast.error).toHaveBeenCalledWith("No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.");
  });

  it("cualquier otro error: mensaje genérico en español, sin el texto en inglés del backend", async () => {
    await refuse(makeAxiosError(500, "Internal server error"));

    expect(toast.error).toHaveBeenCalledWith("No se pudo cambiar el rol. Intenta nuevamente.");
  });

  it("refresca la lista y el overview aunque falle, porque la fila en pantalla puede estar vieja", async () => {
    const { invalidate } = await refuse(makeAxiosError(500, "Internal server error"));

    expect(invalidate).toHaveBeenCalledWith({ queryKey: [USERS_QUERY_KEY] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [ESTABLISHMENTS_QUERY_KEY, "overview"] });
  });
});
