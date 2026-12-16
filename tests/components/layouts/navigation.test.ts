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
      "/dashboard/contact-messages",
      "/dashboard/demos",
      "/dashboard/contact",
      "/dashboard/roles",
      "/dashboard/permissions",
      "/dashboard/subscribers",
      "/dashboard/plans",
      "/dashboard/payment-methods",
      "/dashboard/payments",
      "/dashboard/payment-claims",
      "/dashboard/grants",
      "/dashboard/notifications",
      "/dashboard/settings",
    ]);
  });

  it("Suscripciones, Pagos, Comprobantes y Bonificaciones cuelgan de Facturación, junto a Planes y Métodos de pago", () => {
    const billing = NAV_SECTIONS.find((section) => section.label === "Facturación");
    expect(billing?.items.map((item) => item.href)).toEqual([
      "/dashboard/subscribers",
      "/dashboard/plans",
      "/dashboard/payment-methods",
      "/dashboard/payments",
      "/dashboard/payment-claims",
      "/dashboard/grants",
    ]);
  });

  it("Pagos no se activa con Comprobantes (ni al revés) aunque las rutas compartan prefijo", () => {
    expect(isNavItemActive("/dashboard/payment-claims", "/dashboard/payments")).toBe(false);
    expect(isNavItemActive("/dashboard/payments", "/dashboard/payment-claims")).toBe(false);
    expect(isNavItemActive("/dashboard/payment-claims", "/dashboard/payment-claims")).toBe(true);
  });

  it("Pagos no se activa con Métodos de pago aunque las rutas compartan prefijo", () => {
    expect(isNavItemActive("/dashboard/payment-methods", "/dashboard/payments")).toBe(false);
    expect(isNavItemActive("/dashboard/payments", "/dashboard/payments")).toBe(true);
  });

  it("los datos de contacto de OrderNow van en 'Plataforma', sin contador", () => {
    const platform = NAV_SECTIONS.find((section) => section.label === "Plataforma");
    const contact = platform?.items.find((item) => item.href === "/dashboard/contact");
    expect(contact?.label).toBe("Datos de contacto");
    expect(contact?.badge).toBeUndefined();
  });

  it("los mensajes de contacto van en 'Plataforma' y no se confunden con los datos de contacto", () => {
    const platform = NAV_SECTIONS.find((section) => section.label === "Plataforma");
    const messages = platform?.items.find((item) => item.href === "/dashboard/contact-messages");
    expect(messages?.label).toBe("Mensajes de contacto");
    expect(messages?.badge).toBe("contact-messages");
    expect(isNavItemActive("/dashboard/contact-messages", "/dashboard/contact")).toBe(false);
    expect(isNavItemActive("/dashboard/contact", "/dashboard/contact-messages")).toBe(false);
    expect(isNavItemActive("/dashboard/contact-messages", "/dashboard/contact-messages")).toBe(true);
  });

  it("las demos van en 'Plataforma', con su contador, y no se confunden con los datos de contacto", () => {
    const platform = NAV_SECTIONS.find((section) => section.label === "Plataforma");
    const demos = platform?.items.find((item) => item.href === "/dashboard/demos");
    expect(demos?.label).toBe("Demos");
    expect(demos?.badge).toBe("demo-bookings");
    expect(isNavItemActive("/dashboard/demos", "/dashboard/demos")).toBe(true);
    expect(isNavItemActive("/dashboard/demos", "/dashboard/contact")).toBe(false);
  });

  it("el chat, los mensajes de contacto, las demos y los comprobantes son los únicos items con contador en vivo", () => {
    const platform = NAV_SECTIONS.find((section) => section.label === "Plataforma");
    expect(platform?.items.map((item) => item.href)).toContain("/dashboard/chat");
    expect(items.filter((item) => item.badge).map((item) => [item.href, item.badge])).toEqual([
      ["/dashboard/chat", "support-chat"],
      ["/dashboard/contact-messages", "contact-messages"],
      ["/dashboard/demos", "demo-bookings"],
      ["/dashboard/payment-claims", "payment-claims"],
    ]);
  });

  it("las etiquetas están en español", () => {
    expect(items.map((item) => item.label)).toEqual([
      "Inicio",
      "Usuarios",
      "Establecimientos",
      "Empleados",
      "Chat con restaurantes",
      "Mensajes de contacto",
      "Demos",
      "Datos de contacto",
      "Roles",
      "Permisos",
      "Suscripciones",
      "Planes",
      "Métodos de pago",
      "Pagos",
      "Comprobantes",
      "Bonificaciones",
      "Notificaciones",
      "Configuración",
    ]);
  });
});
