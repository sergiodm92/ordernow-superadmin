import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { forwardRef, type AnchorHTMLAttributes } from "react";

vi.setConfig({ testTimeout: 30_000 });

const nav = vi.hoisted(() => ({ pathname: "/dashboard/users/user-1" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const logout = vi.hoisted(() => vi.fn());
vi.mock("@/modules/auth/hooks/useLogout", () => ({ useLogout: () => ({ logout, isLoggingOut: false }) }));

// The bell loads the notifications API; its internals are not what these tests are about.
vi.mock("@/modules/notifications/components/NotificationBell", () => ({
  NotificationBell: () => <button type="button">Notificaciones (campana)</button>,
}));

// The chat's unread counter and its toast watcher read the backend through react-query: they are covered
// in tests/modules/support-chat. Here the counter is a variable and nothing is announced.
const chat = vi.hoisted(() => ({ unread: 0 }));
vi.mock("@/modules/support-chat/hooks/useSupportQueries", () => ({
  useAdminUnread: () => ({ data: chat.unread }),
  useAdminUnreadRows: () => ({ data: undefined }),
}));

// The receipts counter polls the backend through react-query (covered in tests/modules/billing): here it is a variable.
const claims = vi.hoisted(() => ({ pending: 0 }));
vi.mock("@/modules/billing/hooks/useBilling", () => ({
  usePendingPaymentClaimsCount: () => ({ data: claims.pending }),
}));

// Same for the contact messages counter (covered in tests/modules/contact-messages).
const contactMessages = vi.hoisted(() => ({ count: 0 }));
vi.mock("@/modules/contact-messages/hooks/useContactMessages", () => ({
  useNewContactMessagesCount: () => ({ data: contactMessages.count }),
}));

// And the counter of the demos still to give (covered in tests/modules/demo-bookings).
const demos = vi.hoisted(() => ({ count: 0 }));
vi.mock("@/modules/demo-bookings/hooks/useDemoBookings", () => ({
  useUpcomingDemoBookingsCount: () => ({ data: demos.count }),
}));

// Like the real Link, it forwards its ref (Radix tooltips need it when the sidebar is folded).
vi.mock("next/link", () => ({
  default: forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>(
    ({ href, children, onClick, ...props }, ref) => (
      <a
        ref={ref}
        href={href}
        {...props}
        onClick={(event) => {
          // jsdom cannot navigate: keep the click inside the page.
          event.preventDefault();
          onClick?.(event);
        }}
      >
        {children}
      </a>
    )
  ),
}));

import { DashboardShell } from "@/components/layouts/DashboardShell";
import { SidebarProvider } from "@/contexts/SidebarContext";
import { useAuthStore } from "@/modules/auth/store/auth";
import { clearSession } from "@/modules/auth/utils/session";
import { makeUser } from "../../helpers/auth";

// A function (not a constant element): re-rendering with the very same element makes React skip the render.
const shell = () => (
  <SidebarProvider>
    <DashboardShell>
      <p>Contenido de la página</p>
    </DashboardShell>
  </SidebarProvider>
);

const renderShell = () => render(shell());

/** The desktop sidebar is always in the DOM (CSS hides it below `md`): scope queries to it. */
const desktopSidebar = () => within(document.querySelector("aside") as HTMLElement);

beforeEach(() => {
  vi.clearAllMocks();
  clearSession();
  nav.pathname = "/dashboard/users/user-1";
  chat.unread = 0;
  claims.pending = 0;
  contactMessages.count = 0;
  demos.count = 0;
  useAuthStore.getState().login("access-1", "refresh-1", 3600, makeUser());
});

describe("Sidebar", () => {
  it("lista las secciones en español y marca la actual con aria-current, también en rutas anidadas", () => {
    renderShell();
    const sidebar = desktopSidebar();

    ["Inicio", "Usuarios", "Establecimientos", "Empleados", "Chat con restaurantes", "Roles", "Permisos", "Planes", "Métodos de pago", "Pagos", "Comprobantes", "Bonificaciones", "Notificaciones", "Configuración"].forEach(
      (label) => expect(sidebar.getByRole("link", { name: label })).toBeInTheDocument()
    );
    expect(sidebar.getByRole("link", { name: "Usuarios" })).toHaveAttribute("aria-current", "page");
    expect(sidebar.getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current");
    expect(sidebar.getByRole("link", { name: "Roles" })).not.toHaveAttribute("aria-current");
  });

  it("el chat muestra cuántas conversaciones tienen mensajes sin leer, y sin ninguna no dibuja el contador", () => {
    chat.unread = 4;
    const { unmount } = renderShell();
    const link = desktopSidebar().getByRole("link", { name: /Chat con restaurantes/ });
    expect(link).toHaveAttribute("href", "/dashboard/chat");
    expect(link).toHaveTextContent("4");
    expect(link).toHaveTextContent("4 conversaciones sin leer");
    unmount();

    chat.unread = 0;
    renderShell();
    expect(desktopSidebar().getByRole("link", { name: "Chat con restaurantes" })).not.toHaveTextContent(/\d/);
  });

  it("Comprobantes muestra cuántos esperan revisión, con 99+ arriba de 99, y sin ninguno no dibuja el contador", () => {
    claims.pending = 3;
    const { unmount } = renderShell();
    const link = desktopSidebar().getByRole("link", { name: /Comprobantes/ });
    expect(link).toHaveAttribute("href", "/dashboard/payment-claims");
    expect(link).toHaveTextContent("3 comprobantes por revisar");
    unmount();

    claims.pending = 1;
    const single = renderShell();
    expect(desktopSidebar().getByRole("link", { name: /Comprobantes/ })).toHaveTextContent("1 comprobante por revisar");
    single.unmount();

    claims.pending = 150;
    const many = renderShell();
    expect(desktopSidebar().getByRole("link", { name: /Comprobantes/ })).toHaveTextContent("99+");
    many.unmount();

    claims.pending = 0;
    renderShell();
    expect(desktopSidebar().getByRole("link", { name: "Comprobantes" })).not.toHaveTextContent(/\d/);
  });

  it("Mensajes de contacto muestra cuántos mensajes nuevos hay, con 99+ arriba de 99, y sin ninguno no dibuja el contador", () => {
    contactMessages.count = 3;
    const { unmount } = renderShell();
    const link = desktopSidebar().getByRole("link", { name: /Mensajes de contacto/ });
    expect(link).toHaveAttribute("href", "/dashboard/contact-messages");
    expect(link).toHaveTextContent("3 mensajes nuevos");
    unmount();

    contactMessages.count = 1;
    const single = renderShell();
    expect(desktopSidebar().getByRole("link", { name: /Mensajes de contacto/ })).toHaveTextContent("1 mensaje nuevo");
    single.unmount();

    contactMessages.count = 150;
    const many = renderShell();
    expect(desktopSidebar().getByRole("link", { name: /Mensajes de contacto/ })).toHaveTextContent("99+");
    many.unmount();

    contactMessages.count = 0;
    renderShell();
    expect(desktopSidebar().getByRole("link", { name: "Mensajes de contacto" })).not.toHaveTextContent(/\d/);
  });

  it("Demos muestra cuántas quedan por dar, con 99+ arriba de 99, y sin ninguna no dibuja el contador", () => {
    demos.count = 3;
    const { unmount } = renderShell();
    const link = desktopSidebar().getByRole("link", { name: /Demos/ });
    expect(link).toHaveAttribute("href", "/dashboard/demos");
    expect(link).toHaveTextContent("3 demos por dar");
    unmount();

    demos.count = 1;
    const single = renderShell();
    expect(desktopSidebar().getByRole("link", { name: /Demos/ })).toHaveTextContent("1 demo por dar");
    single.unmount();

    demos.count = 150;
    const many = renderShell();
    expect(desktopSidebar().getByRole("link", { name: /Demos/ })).toHaveTextContent("99+");
    many.unmount();

    demos.count = 0;
    renderShell();
    expect(desktopSidebar().getByRole("link", { name: "Demos" })).not.toHaveTextContent(/\d/);
  });

  it("plegado, el nombre accesible de Comprobantes suma cuántos esperan revisión", async () => {
    claims.pending = 2;
    renderShell();

    await userEvent.click(desktopSidebar().getByRole("button", { name: "Menú lateral" }));

    expect(desktopSidebar().getByRole("link", { name: "Comprobantes, 2 comprobantes por revisar" })).toBeInTheDocument();
  });

  it("muestra al usuario con su rol y la campana de notificaciones en el pie", () => {
    renderShell();
    const sidebar = desktopSidebar();

    expect(sidebar.getByText("Sergio Root")).toBeInTheDocument();
    // "Superadmin" is also the brand caption: the role is the second line of the user block.
    expect(sidebar.getByText("Superadmin", { selector: "span.truncate" })).toBeInTheDocument();
    expect(sidebar.getByRole("button", { name: /Notificaciones \(campana\)/ })).toBeInTheDocument();
    expect(sidebar.getByRole("button", { name: "Cambiar tema" })).toBeInTheDocument();
  });

  it("'Cerrar sesión' ejecuta el logout", async () => {
    renderShell();

    await userEvent.click(desktopSidebar().getByRole("button", { name: "Cerrar sesión" }));

    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("se pliega con el botón: los items conservan su nombre accesible y el contenido corre su margen", async () => {
    renderShell();
    const toggle = desktopSidebar().getByRole("button", { name: "Menú lateral" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("main")).toHaveClass("md:pl-[260px]");

    await userEvent.click(toggle);

    expect(desktopSidebar().getByRole("button", { name: "Menú lateral" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("main")).toHaveClass("md:pl-[72px]");
    expect(desktopSidebar().getByRole("link", { name: "Usuarios" })).toHaveAttribute("aria-current", "page");
    expect(desktopSidebar().getByRole("button", { name: "Cerrar sesión" })).toBeInTheDocument();
  });
});

describe("Navegación en pantallas chicas", () => {
  it("el botón del encabezado abre el cajón, que se cierra con Escape", async () => {
    renderShell();
    const menuButton = screen.getByRole("button", { name: "Abrir menú de navegación" });
    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.click(menuButton);

    const drawer = await screen.findByRole("dialog", { name: "Menú de navegación" });
    expect(within(drawer).getByRole("link", { name: "Usuarios" })).toHaveAttribute("aria-current", "page");
    expect(within(drawer).getByRole("button", { name: "Cerrar menú" })).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("el cajón está siempre expandido y se cierra al elegir una sección", async () => {
    renderShell();
    // Even with the desktop sidebar folded, the drawer shows names (it has its own provider).
    await userEvent.click(desktopSidebar().getByRole("button", { name: "Menú lateral" }));
    await userEvent.click(screen.getByRole("button", { name: "Abrir menú de navegación" }));

    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText("Plataforma")).toBeInTheDocument();

    await userEvent.click(within(drawer).getByRole("link", { name: "Roles" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("se cierra solo cuando cambia la ruta (por ejemplo, con el botón atrás del navegador)", async () => {
    const { rerender } = renderShell();
    await userEvent.click(screen.getByRole("button", { name: "Abrir menú de navegación" }));
    await screen.findByRole("dialog");

    nav.pathname = "/dashboard/roles";
    rerender(shell());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("el botón 'Cerrar menú' cierra el cajón", async () => {
    renderShell();
    await userEvent.click(screen.getByRole("button", { name: "Abrir menú de navegación" }));

    await userEvent.click(await screen.findByRole("button", { name: "Cerrar menú" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
