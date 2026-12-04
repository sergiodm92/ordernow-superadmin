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
      "/dashboard/chat",
      "/dashboard/roles",
      "/dashboard/permissions",
      "/dashboard/plans",
      "/dashboard/payment-methods",
      "/dashboard/payments",
      "/dashboard/grants",
      "/dashboard/notifications",
      "/dashboard/settings",
    ]);
  });

  it("Pagos y Bonificaciones cuelgan de Facturación, junto a Planes y Métodos de pago", () => {
    const billing = NAV_SECTIONS.find((section) => section.label === "Facturación");
    expect(billing?.items.map((item) => item.href)).toEqual([
      "/dashboard/plans",
      "/dashboard/payment-methods",
      "/dashboard/payments",
      "/dashboard/grants",
    ]);
  });

  it("Pagos no se activa con Métodos de pago aunque las rutas compartan prefijo", () => {
    expect(isNavItemActive("/dashboard/payment-methods", "/dashboard/payments")).toBe(false);
    expect(isNavItemActive("/dashboard/payments", "/dashboard/payments")).toBe(true);
  });

  it("el chat va en 'Plataforma' y es el único item con contador en vivo", () => {
    const platform = NAV_SECTIONS.find((section) => section.label === "Plataforma");
    expect(platform?.items.map((item) => item.href)).toContain("/dashboard/chat");
    expect(items.filter((item) => item.badge).map((item) => item.href)).toEqual(["/dashboard/chat"]);
  });

  it("las etiquetas están en español", () => {
    expect(items.map((item) => item.label)).toEqual([
      "Inicio",
      "Usuarios",
      "Establecimientos",
      "Empleados",
      "Chat con restaurantes",
      "Roles",
      "Permisos",
      "Planes",
      "Métodos de pago",
      "Pagos",
      "Bonificaciones",
      "Notificaciones",
      "Configuración",
    ]);
  });
});
