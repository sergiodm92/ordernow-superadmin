import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { toast } from "sonner";

import { RootProviders } from "@/providers/RootProviders";

// jsdom has no matchMedia, which next-themes and sonner both read to follow the system theme.
beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
    onchange: null,
  }));
});

const toastHosts = () => document.querySelectorAll('section[aria-label^="Notifications"]');

describe("RootProviders: el tema y el único host de toasts de todas las rutas", () => {
  it("dibuja a sus hijos y exactamente un Toaster", () => {
    render(
      <RootProviders>
        <p>contenido</p>
      </RootProviders>
    );

    expect(screen.getByText("contenido")).toBeInTheDocument();
    expect(toastHosts()).toHaveLength(1);
  });

  // Regresión: /login no tenía Toaster, así que sus toasts (contraseña incorrecta, demasiados
  // intentos...) nunca se veían. Cualquier ruta que solo tenga estos providers tiene que mostrarlos.
  it("un toast disparado desde una página que solo tiene estos providers (como /login) se ve", async () => {
    render(
      <RootProviders>
        <p>pantalla de login</p>
      </RootProviders>
    );

    act(() => {
      toast.error("Contraseña incorrecta");
    });

    expect(await screen.findByText("Contraseña incorrecta")).toBeInTheDocument();
  });

  it("sigue habiendo un solo <Toaster /> en el código: si otro layout monta uno, los avisos saldrían dobles", () => {
    const sourceFiles = (dir: string): string[] =>
      readdirSync(dir).flatMap((entry) => {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) return entry === "node_modules" ? [] : sourceFiles(full);
        return /\.(tsx|ts)$/.test(entry) ? [full] : [];
      });
    const root = path.resolve(__dirname, "../..");
    const hosts = ["app", "providers", "components", "modules"]
      .flatMap((dir) => sourceFiles(path.join(root, dir)))
      .filter((file) => /<Toaster[\s/>]/.test(readFileSync(file, "utf8")));

    expect(hosts.map((file) => path.relative(root, file))).toEqual(["providers/RootProviders.tsx"]);
  });
});
