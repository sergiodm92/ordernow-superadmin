import { describe, expect, it } from "vitest";
import { NAV_SECTIONS, isNavItemActive } from "@/components/layouts/navigation";

describe("isNavItemActive", () => {
  it("Inicio solo coincide exacto: toda ruta del dashboard empieza con /dashboard", () => {
    expect(isNavItemActive("/dashboard", "/dashboard")).toBe(true);
    expect(isNavItemActive("/dashboard/users", "/dashboard")).toBe(false);
  });

  it("una ruta anidada mantiene activa su sección", () => {
    expect(isNavItemActive("/dashboard/users", "/dashboard/users")).toBe(true);
    expect(isNavItemActive("/dashboard/users/user-1/edit", "/dashboard/users")).toBe(true);
  });

  it("no confunde rutas que solo comparten el prefijo", () => {
    expect(isNavItemActive("/dashboard/users-archive", "/dashboard/users")).toBe(false);
    expect(isNavItemActive("/dashboard/roles", "/dashboard/users")).toBe(false);
  });

  it("sin ruta no hay nada activo", () => {
    expect(isNavItemActive(null, "/dashboard")).toBe(false);
  });
});

describe("NAV_SECTIONS", () => {
  const items = NAV_SECTIONS.flatMap((section) => section.items);

  it("conserva las rutas del dashboard, sin repetidas", () => {
    expect(items.map((item) => item.href)).toEqual([
      "/dashboard",
      "/dashboard/users",
      "/dashboard/establishments",
      "/dashboard/employees",
      "/dashboard/roles",
      "/dashboard/permissions",
      "/dashboard/plans",
      "/dashboard/payment-methods",
      "/dashboard/notifications",
      "/dashboard/settings",
    ]);
  });

  it("las etiquetas están en español", () => {
    expect(items.map((item) => item.label)).toEqual([
      "Inicio",
      "Usuarios",
      "Establecimientos",
      "Empleados",
      "Roles",
      "Permisos",
      "Planes",
      "Métodos de pago",
      "Notificaciones",
      "Configuración",
    ]);
  });
});
