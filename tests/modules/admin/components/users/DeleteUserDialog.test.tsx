import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({ deleteUserService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { DeleteUserDialog } from "@/modules/admin/components/users/DeleteUserDialog";
import { makeAdminUser } from "../../../../helpers/users";

const user = makeAdminUser();
const onSuccess = vi.fn();
const onOpenChange = vi.fn();

const renderDialog = (ownedEstablishments = 0) => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DeleteUserDialog
        user={user}
        open
        onOpenChange={onOpenChange}
        onSuccess={onSuccess}
        ownedEstablishments={ownedEstablishments}
      />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  service.deleteUserService.mockResolvedValue(null);
});

describe("DeleteUserDialog", () => {
  it("pide confirmación en un diálogo y no borra hasta confirmar", () => {
    renderDialog();

    expect(screen.getByRole("alertdialog")).toHaveTextContent("Ana García");
    expect(screen.getByRole("alertdialog")).toHaveTextContent("no se puede deshacer");
    expect(service.deleteUserService).not.toHaveBeenCalled();
  });

  it("al confirmar borra al usuario, avisa y refresca", async () => {
    const ui = renderDialog();

    await ui.click(screen.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(service.deleteUserService).toHaveBeenCalledTimes(1));
    expect(service.deleteUserService.mock.calls[0][0]).toBe(user.id);
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith("Usuario Ana García eliminado");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("si el backend rechaza (un dueño, un plan que se sigue cobrando...) no cierra ni duplica el aviso del interceptor", async () => {
    service.deleteUserService.mockRejectedValue(new Error("Request failed"));
    const ui = renderDialog();

    await ui.click(screen.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(service.deleteUserService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Eliminar" })).toBeEnabled());
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("si el usuario es dueño de establecimientos avisa que el backend no lo deja eliminar", () => {
    renderDialog(2);

    expect(screen.getByRole("alert")).toHaveTextContent("dueño de 2 establecimientos");
  });

  it("un usuario sin establecimientos no muestra ese aviso", () => {
    renderDialog(0);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
