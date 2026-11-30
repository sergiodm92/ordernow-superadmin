import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({ updateUserService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { EditUserDialog } from "@/modules/admin/components/users/EditUserDialog";
import type { AdminUser } from "@/modules/admin/types/user";
import { makeAdminUser } from "../../../../helpers/users";

const user = makeAdminUser();
const onSuccess = vi.fn();

const withClient = (children: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

const renderDialog = (target: AdminUser = user, onOpenChange = vi.fn()) => {
  render(withClient(<EditUserDialog user={target} open onOpenChange={onOpenChange} onSuccess={onSuccess} />));
  return { ui: userEvent.setup(), onOpenChange };
};

const save = (ui: ReturnType<typeof userEvent.setup>) => ui.click(screen.getByRole("button", { name: "Guardar cambios" }));
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

beforeEach(() => {
  vi.clearAllMocks();
  service.updateUserService.mockResolvedValue({});
});

describe("EditUserDialog: qué se manda", () => {
  it("abre con los valores actuales del usuario", () => {
    renderDialog();

    expect(field("Email")).toHaveValue("ana@example.com");
    expect(field("Nombre")).toHaveValue("Ana");
    expect(field("Apellido")).toHaveValue("García");
    expect(field("Teléfono (opcional)")).toHaveValue("+54 11 5555-1234");
  });

  it("no manda roles (el backend los ignora y daba un éxito falso) ni el email si no cambió", async () => {
    const { ui, onOpenChange } = renderDialog();

    await ui.clear(field("Nombre"));
    await ui.type(field("Nombre"), "Anita");
    await save(ui);

    await waitFor(() => expect(service.updateUserService).toHaveBeenCalledTimes(1));
    const payload = service.updateUserService.mock.calls[0][0];
    expect(payload).toEqual({
      id: user.id,
      firstName: "Anita",
      lastName: "García",
      phoneNumber: "+54 11 5555-1234",
    });
    expect(payload).not.toHaveProperty("roles");
    expect(payload).not.toHaveProperty("email");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toast.success).toHaveBeenCalledWith("Usuario actualizado");
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("el teléfono es opcional: vacío se manda como null, que es como el backend lo borra", async () => {
    const { ui } = renderDialog();

    await ui.clear(field("Teléfono (opcional)"));
    await save(ui);

    await waitFor(() => expect(service.updateUserService).toHaveBeenCalledTimes(1));
    expect(service.updateUserService.mock.calls[0][0].phoneNumber).toBeNull();
  });

  it("un usuario sin teléfono se puede guardar", async () => {
    const { ui } = renderDialog(makeAdminUser({ phoneNumber: null }));

    expect(field("Teléfono (opcional)")).toHaveValue("");
    await save(ui);

    await waitFor(() => expect(service.updateUserService).toHaveBeenCalledTimes(1));
  });

  it("rechaza un teléfono con un formato que el backend no acepta", async () => {
    const { ui } = renderDialog();

    await ui.clear(field("Teléfono (opcional)"));
    await ui.type(field("Teléfono (opcional)"), "llamar a la tarde");
    await save(ui);

    expect(await screen.findByText(/Teléfono inválido/)).toBeInTheDocument();
    expect(service.updateUserService).not.toHaveBeenCalled();
  });

  it("si el backend rechaza, el diálogo queda abierto y no se duplica el aviso del interceptor", async () => {
    service.updateUserService.mockRejectedValue(new Error("Request failed"));
    const { ui, onOpenChange } = renderDialog();

    await save(ui);

    await waitFor(() => expect(service.updateUserService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled());
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});

describe("EditUserDialog: email", () => {
  it("avisa en español que cambiar el email deja la cuenta sin verificar, y lo manda cuando cambia", async () => {
    const { ui } = renderDialog();
    expect(screen.queryByText(/queda sin verificar/)).not.toBeInTheDocument();

    await ui.clear(field("Email"));
    await ui.type(field("Email"), "nueva@example.com");

    expect(screen.getByRole("status")).toHaveTextContent(/queda sin verificar/);

    await save(ui);
    await waitFor(() => expect(service.updateUserService).toHaveBeenCalledTimes(1));
    expect(service.updateUserService.mock.calls[0][0].email).toBe("nueva@example.com");
  });

  it("el aviso desaparece si se vuelve al email original", async () => {
    const { ui } = renderDialog();

    await ui.clear(field("Email"));
    await ui.type(field("Email"), "otra@example.com");
    expect(screen.getByText(/queda sin verificar/)).toBeInTheDocument();

    await ui.clear(field("Email"));
    await ui.type(field("Email"), "ana@example.com");
    expect(screen.queryByText(/queda sin verificar/)).not.toBeInTheDocument();
  });

  it("rechaza un email inválido con el mensaje en español", async () => {
    const { ui } = renderDialog();

    await ui.clear(field("Email"));
    await ui.type(field("Email"), "no-es-un-email");
    await save(ui);

    expect(await screen.findByText("Email inválido")).toBeInTheDocument();
    expect(service.updateUserService).not.toHaveBeenCalled();
  });
});

describe("EditUserDialog: roles", () => {
  it("los muestra de solo lectura: ya no hay checkboxes que prometían un cambio que el backend ignora", () => {
    renderDialog(makeAdminUser({ roles: [{ id: "r1", name: "ROLE_ADMIN" } as never, { id: "r2", name: "ROLE_WAITER" } as never] }));

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByText("ROLE_ADMIN")).toBeInTheDocument();
    expect(screen.getByText("ROLE_WAITER")).toBeInTheDocument();
    expect(screen.getByText(/Los roles no se pueden cambiar/)).toBeInTheDocument();
  });
});

describe("EditUserDialog: valores al reabrir (el formulario no se queda con los de la primera vez)", () => {
  /** Como la página: guarda la fila elegida y, al guardar, el listado se refresca con los datos nuevos. */
  function Harness() {
    const [row, setRow] = useState(user);
    const [open, setOpen] = useState(true);
    return (
      <>
        <button onClick={() => setOpen(true)}>Reabrir</button>
        <EditUserDialog
          user={row}
          open={open}
          onOpenChange={setOpen}
          onSuccess={() => setRow((current) => ({ ...current, firstName: "Anita" }))}
        />
      </>
    );
  }

  it("después de guardar y reabrir muestra los valores guardados, no los de la primera vez", async () => {
    render(withClient(<Harness />));
    const ui = userEvent.setup();

    await ui.clear(field("Nombre"));
    await ui.type(field("Nombre"), "Anita");
    await save(ui);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await ui.click(screen.getByRole("button", { name: "Reabrir" }));

    expect(field("Nombre")).toHaveValue("Anita");
  });

  it("al cerrar sin guardar y reabrir, descarta lo escrito y vuelve a los valores del usuario", async () => {
    render(withClient(<Harness />));
    const ui = userEvent.setup();

    await ui.clear(field("Nombre"));
    await ui.type(field("Nombre"), "Borrador sin guardar");
    await ui.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await ui.click(screen.getByRole("button", { name: "Reabrir" }));

    expect(field("Nombre")).toHaveValue("Ana");
  });

  it("al pasar a editar a otro usuario muestra los datos del otro", () => {
    const other = makeAdminUser({ id: "other-id", firstName: "Beto", lastName: "Pérez", email: "beto@example.com", phoneNumber: null });
    const { rerender } = render(withClient(<EditUserDialog user={user} open onOpenChange={vi.fn()} onSuccess={onSuccess} />));

    rerender(withClient(<EditUserDialog user={other} open onOpenChange={vi.fn()} onSuccess={onSuccess} />));

    expect(field("Nombre")).toHaveValue("Beto");
    expect(field("Email")).toHaveValue("beto@example.com");
    expect(field("Teléfono (opcional)")).toHaveValue("");
  });
});
