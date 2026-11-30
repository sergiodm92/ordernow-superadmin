import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({ createUserService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { CreateUserDialog } from "@/modules/admin/components/users/CreateUserDialog";
import { satisfiesBackendPasswordRules } from "@/modules/admin/utils/temporaryPassword";
import { roleNamed } from "../../../../helpers/auth";

const roles = [roleNamed("ROLE_ADMIN"), roleNamed("ROLE_WAITER")];
const onUserCreated = vi.fn();

const renderDialog = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CreateUserDialog roles={roles} onUserCreated={onUserCreated} />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const open = (ui: ReturnType<typeof userEvent.setup>) => ui.click(screen.getByRole("button", { name: "Nuevo usuario" }));

const fillValidForm = async (ui: ReturnType<typeof userEvent.setup>) => {
  await ui.type(screen.getByLabelText("Email"), "ana@example.com");
  await ui.type(screen.getByLabelText("Nombre"), "Ana");
  await ui.type(screen.getByLabelText("Apellido"), "García");
  await ui.click(screen.getByRole("checkbox", { name: "ROLE_WAITER" }));
};

const submit = (ui: ReturnType<typeof userEvent.setup>) => ui.click(screen.getByRole("button", { name: "Crear usuario" }));

/** The password the dialog shows, read from the page (it is the only <code> in the dialog). */
const shownPassword = () => screen.getByRole("dialog").querySelector("code")?.textContent ?? "";

beforeEach(() => {
  vi.clearAllMocks();
  service.createUserService.mockResolvedValue({ id: "new-user" });
});

describe("CreateUserDialog: crear", () => {
  it("manda una contraseña que cumple la regla del backend (antes mandaba '  ' y el backend daba 400)", async () => {
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);

    await waitFor(() => expect(service.createUserService).toHaveBeenCalledTimes(1));
    const payload = service.createUserService.mock.calls[0][0];
    expect(payload.password).not.toBe("  ");
    expect(satisfiesBackendPasswordRules(payload.password)).toBe(true);
    expect(payload).toMatchObject({
      email: "ana@example.com",
      firstName: "Ana",
      lastName: "García",
      roles: ["ROLE_WAITER"],
    });
  });

  it("no manda phoneNumber si queda vacío (el backend lo tiene como opcional) y lo manda si se completa", async () => {
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);
    await waitFor(() => expect(service.createUserService).toHaveBeenCalledTimes(1));
    expect(service.createUserService.mock.calls[0][0]).not.toHaveProperty("phoneNumber");

    await ui.click(screen.getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await open(ui);
    await fillValidForm(ui);
    await ui.type(screen.getByLabelText("Teléfono (opcional)"), "+54 11 5555-1234");
    await submit(ui);

    await waitFor(() => expect(service.createUserService).toHaveBeenCalledTimes(2));
    expect(service.createUserService.mock.calls[1][0].phoneNumber).toBe("+54 11 5555-1234");
  });

  it("muestra la contraseña temporal una vez, con la misma que mandó, y avisa que no se vuelve a mostrar", async () => {
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);

    await screen.findByText("Usuario creado");
    const sent = service.createUserService.mock.calls[0][0].password;
    expect(shownPassword()).toBe(sent);
    expect(screen.getByRole("alert")).toHaveTextContent("no se volverá a mostrar");
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Usuario creado");
    expect(onUserCreated).toHaveBeenCalledTimes(1);
  });

  it("ya no dice que el usuario recibirá un correo para fijar su contraseña (el backend no manda ninguno)", async () => {
    const ui = renderDialog();
    await open(ui);

    expect(screen.queryByText(/recibirá un correo|will receive an email/i)).not.toBeInTheDocument();
    expect(screen.getByText(/contraseña temporal que verás una sola vez/)).toBeInTheDocument();
  });

  it("el botón Copiar deja la contraseña en el portapapeles", async () => {
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);
    await screen.findByText("Usuario creado");

    await ui.click(screen.getByRole("button", { name: "Copiar contraseña" }));

    expect(await navigator.clipboard.readText()).toBe(shownPassword());
    expect(toast.success).toHaveBeenCalledWith("Contraseña copiada");
  });

  it("Escape no cierra el paso de la contraseña (se perdería): solo Listo", async () => {
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);
    await screen.findByText("Usuario creado");

    await ui.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(shownPassword()).not.toBe("");

    await ui.click(screen.getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("al cerrar y volver a abrir no queda ni la contraseña ni los datos anteriores", async () => {
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);
    await screen.findByText("Usuario creado");
    const password = shownPassword();

    await ui.click(screen.getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await open(ui);

    expect(screen.queryByText("Usuario creado")).not.toBeInTheDocument();
    expect(screen.queryByText(password)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByRole("checkbox", { name: "ROLE_WAITER" })).not.toBeChecked();
  });

  it("si el backend rechaza, el formulario queda abierto con lo escrito, sin contraseña ni aviso de éxito", async () => {
    service.createUserService.mockRejectedValue(new Error("Request failed"));
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);

    await waitFor(() => expect(service.createUserService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Crear usuario" })).toBeEnabled());
    expect(screen.queryByText("Usuario creado")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("ana@example.com");
    expect(toast.success).not.toHaveBeenCalled();
    // El aviso del error lo muestra el interceptor de axios: aquí no se duplica
    expect(toast.error).not.toHaveBeenCalled();
    expect(onUserCreated).not.toHaveBeenCalled();
  });

  it("si el servidor no responde (timeout o red caída) avisa que el usuario pudo haberse creado y que revise la lista antes de reintentar, sin reintentar solo", async () => {
    service.createUserService.mockRejectedValue(new AxiosError("timeout of 30000ms exceeded", "ECONNABORTED"));
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("No pudimos confirmar si el usuario se creó");
    expect(notice).toHaveTextContent("revisa la lista de usuarios");
    // Sigue el formulario con lo escrito, y no hubo un segundo intento por su cuenta
    expect(screen.getByLabelText("Email")).toHaveValue("ana@example.com");
    expect(service.createUserService).toHaveBeenCalledTimes(1);
    expect(onUserCreated).not.toHaveBeenCalled();
  });

  it("un rechazo con respuesta del backend (ej. 400) no muestra el aviso de 'sin confirmar'", async () => {
    service.createUserService.mockRejectedValue(
      new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 400,
        statusText: "",
        headers: {},
        config: {} as never,
        data: { message: "Email already in use" },
      })
    );
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);

    await waitFor(() => expect(screen.getByRole("button", { name: "Crear usuario" })).toBeEnabled());
    expect(screen.queryByText(/No pudimos confirmar/)).not.toBeInTheDocument();
  });

  it("cada intento genera una contraseña nueva", async () => {
    service.createUserService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await submit(ui);
    await waitFor(() => expect(screen.getByRole("button", { name: "Crear usuario" })).toBeEnabled());

    await submit(ui);

    await waitFor(() => expect(service.createUserService).toHaveBeenCalledTimes(2));
    const [first, second] = service.createUserService.mock.calls.map(([payload]) => payload.password);
    expect(first).not.toBe(second);
  });
});

describe("CreateUserDialog: validación", () => {
  it("no manda nada si falta lo requerido, y lo dice en español", async () => {
    const ui = renderDialog();
    await open(ui);
    await submit(ui);

    expect(await screen.findByText("El email es requerido")).toBeInTheDocument();
    expect(screen.getByText("El nombre es requerido")).toBeInTheDocument();
    expect(screen.getByText("El apellido es requerido")).toBeInTheDocument();
    expect(screen.getByText("Selecciona al menos un rol")).toBeInTheDocument();
    expect(service.createUserService).not.toHaveBeenCalled();
  });

  it("rechaza un teléfono con un formato que el backend no acepta", async () => {
    const ui = renderDialog();
    await open(ui);
    await fillValidForm(ui);
    await ui.type(screen.getByLabelText("Teléfono (opcional)"), "llamar a la tarde");
    await submit(ui);

    expect(await screen.findByText(/Teléfono inválido/)).toBeInTheDocument();
    expect(service.createUserService).not.toHaveBeenCalled();
  });

  it("los roles son checkboxes del sistema de diseño con nombre accesible, y se pueden elegir varios", async () => {
    const ui = renderDialog();
    await open(ui);

    const group = screen.getByRole("group", { name: "Roles" });
    await ui.click(within(group).getByRole("checkbox", { name: "ROLE_ADMIN" }));
    await ui.click(within(group).getByRole("checkbox", { name: "ROLE_WAITER" }));
    expect(within(group).getByRole("checkbox", { name: "ROLE_ADMIN" })).toBeChecked();
    expect(within(group).getByRole("checkbox", { name: "ROLE_WAITER" })).toBeChecked();

    await ui.click(within(group).getByRole("checkbox", { name: "ROLE_ADMIN" }));
    expect(within(group).getByRole("checkbox", { name: "ROLE_ADMIN" })).not.toBeChecked();
  });
});
