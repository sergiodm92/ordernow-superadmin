import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

// Con los formularios de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const theme = vi.hoisted(() => ({ current: "system" as string, setTheme: vi.fn() }));
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: theme.current, setTheme: theme.setTheme, resolvedTheme: "light" }),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// La redirección real (window.location.assign) no está implementada en jsdom.
const redirectToLogin = vi.hoisted(() => vi.fn());
vi.mock("@/modules/auth/utils/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/auth/utils/session")>()),
  redirectToLogin,
}));

import SettingsPage from "@/app/(dashboard)/dashboard/settings/page";
import api from "@/config/api.axios";
import { useAuthStore } from "@/modules/auth/store/auth";
import { clearSession } from "@/modules/auth/utils/session";
import { makeUser } from "../../../helpers/auth";

const respond = (config: InternalAxiosRequestConfig, status: number, data: unknown) => {
  const response = { data, status, statusText: "", headers: {}, config };
  if (status >= 200 && status < 300) return Promise.resolve(response);
  return Promise.reject(new AxiosError(`Request failed with status code ${status}`, "ERR_BAD_REQUEST", config, null, response));
};

beforeEach(() => {
  vi.clearAllMocks();
  theme.current = "system";
  clearSession();
  useAuthStore.getState().login("access-1", "refresh-1", 3600, makeUser({ firstName: "Sergio", lastName: "Root", email: "root@ordernow.com" }));
});

describe("SettingsPage: lo que es real", () => {
  it("dibuja 'Configuración' con la cuenta, la apariencia y el cambio de contraseña", () => {
    render(<SettingsPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Configuración" })).toBeInTheDocument();
    expect(screen.getByText("Mi cuenta")).toBeInTheDocument();
    expect(screen.getByText("Apariencia")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Cambiar contraseña" })).toBeInTheDocument();
  });

  it("no queda ningún interruptor de mentira (notificaciones por email o push, doble factor, tiempo de sesión)", () => {
    render(<SettingsPage />);

    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByText(/notifications?|two-factor|session timeout|dark mode/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/doble factor|tiempo de sesión|notificaciones push|notificaciones por email/i)).not.toBeInTheDocument();
  });

  it("muestra los datos de la cuenta que inició sesión, solo lectura, con el rol Superadmin", () => {
    render(<SettingsPage />);

    expect(screen.getByText("Sergio Root")).toBeInTheDocument();
    expect(screen.getByText("root@ordernow.com")).toBeInTheDocument();
    expect(screen.getByText("Superadmin")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /correo|nombre/i })).not.toBeInTheDocument();
  });
});

describe("SettingsPage: apariencia", () => {
  it("ofrece Claro, Oscuro y Sistema, y marca con aria-pressed el tema elegido", () => {
    theme.current = "dark";
    render(<SettingsPage />);

    const group = screen.getByRole("group", { name: "Tema" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Oscuro" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Claro" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Sistema" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Oscuro" })).toHaveClass("border-brand", "bg-brand/10");
  });

  it.each([
    ["Claro", "light"],
    ["Oscuro", "dark"],
    ["Sistema", "system"],
  ])("'%s' cambia el tema a %s", async (label, value) => {
    theme.current = value === "light" ? "dark" : "light";
    render(<SettingsPage />);

    await userEvent.click(screen.getByRole("button", { name: label }));

    expect(theme.setTheme).toHaveBeenCalledWith(value);
  });
});

describe("SettingsPage: cambiar contraseña no cierra la sesión", () => {
  const fillPasswordStep = async (ui: ReturnType<typeof userEvent.setup>) => {
    await ui.type(screen.getByLabelText("Contraseña actual"), "Vieja#123");
    await ui.type(screen.getByLabelText("Nueva contraseña"), "Nueva#1234");
    await ui.type(screen.getByLabelText("Confirmar nueva contraseña"), "Nueva#1234");
    await ui.click(screen.getByRole("button", { name: "Enviar código de verificación" }));
    await ui.type(await screen.findByLabelText("Código de verificación"), "123456");
  };

  it("una contraseña actual incorrecta (401) avisa en español, sigue en el paso del código y mantiene la sesión", async () => {
    api.defaults.adapter = vi.fn(async (config) =>
      config.url === "/auth/change-password"
        ? respond(config, 401, { message: "Current password is incorrect" })
        : respond(config, 200, {})
    );
    const refresh = vi.spyOn(axios, "post");
    const ui = userEvent.setup();
    render(<SettingsPage />);

    await fillPasswordStep(ui);
    await ui.click(screen.getByRole("button", { name: "Verificar código" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("La contraseña actual es incorrecta."));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
    expect(redirectToLogin).not.toHaveBeenCalled();
    expect(useAuthStore.getState().token).toBe("access-1");
    expect(useAuthStore.getState().refreshToken).toBe("refresh-1");
    expect(screen.getByLabelText("Código de verificación")).toBeInTheDocument();
  });

  it("un código incorrecto (401) tampoco cierra la sesión", async () => {
    api.defaults.adapter = vi.fn(async (config) =>
      config.url === "/auth/change-password" ? respond(config, 401, { message: "Invalid or expired code" }) : respond(config, 200, {})
    );
    const refresh = vi.spyOn(axios, "post");
    const ui = userEvent.setup();
    render(<SettingsPage />);

    await fillPasswordStep(ui);
    await ui.click(screen.getByRole("button", { name: "Verificar código" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/código de verificación es inválido o venció/)));
    expect(refresh).not.toHaveBeenCalled();
    expect(redirectToLogin).not.toHaveBeenCalled();
    expect(useAuthStore.getState().token).toBe("access-1");
  });

  it("con el código correcto cambia la contraseña y mantiene la sesión", async () => {
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => respond(config, 200, { success: true }));
    api.defaults.adapter = adapter;
    const ui = userEvent.setup();
    render(<SettingsPage />);

    await fillPasswordStep(ui);
    await ui.click(screen.getByRole("button", { name: "Verificar código" }));

    expect(await screen.findByText("¡Contraseña cambiada exitosamente!")).toBeInTheDocument();
    const changeCall = adapter.mock.calls.map(([config]) => config).find((config) => config.url === "/auth/change-password");
    expect(JSON.parse(changeCall?.data)).toEqual({
      currentPassword: "Vieja#123",
      newPassword: "Nueva#1234",
      confirmPassword: "Nueva#1234",
      twoFactorCode: "123456",
    });
    expect(useAuthStore.getState().token).toBe("access-1");
  });
});
