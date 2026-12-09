import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const services = vi.hoisted(() => ({
  users: { getUsersPageService: vi.fn(), updateStaffUserService: vi.fn(), updateOwnerRoleService: vi.fn() },
  plans: { getPlansService: vi.fn() },
  subscriptions: { getUsersSubscriptionsService: vi.fn(), removeAssignedPlanService: vi.fn() },
  establishments: {
    getEstablishmentsService: vi.fn(),
    getEstablishmentsOverviewService: vi.fn(),
    getEstablishmentsOverviewWithMembersService: vi.fn(),
  },
  roles: { getRolesService: vi.fn() },
}));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...services.users,
}));
vi.mock("@/modules/admin/services/planService", () => services.plans);
vi.mock("@/modules/admin/services/subscriptionService", () => services.subscriptions);
vi.mock("@/modules/admin/services/establishmentService", () => services.establishments);
vi.mock("@/modules/admin/services/roleService", () => services.roles);
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from "sonner";
import UsersPage from "@/app/(dashboard)/dashboard/users/page";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import { formatDate } from "@/modules/admin/utils/establishmentDetail";
import { useAuthStore } from "@/modules/auth/store/auth";
import { makeUser, roleNamed } from "../../../helpers/auth";
import { makeOverview, makeOverviewOwner } from "../../../helpers/establishments";
import { daysFromNow } from "../../../helpers/subscriptions";
import { makeAdminUser } from "../../../helpers/users";

const ana = makeAdminUser({ id: "u-ana", firstName: "Ana", lastName: "García", email: "ana@example.com" });
const beto = makeAdminUser({
  id: "u-beto",
  firstName: "Beto",
  lastName: "Pérez",
  email: "beto@example.com",
  isEmailVerified: false,
  roles: [{ ...roleNamed("ROLE_WAITER"), id: "role-waiter" }],
});
const locked = makeAdminUser({ id: "u-lock", firstName: "Lola", lastName: "Ruiz", email: "lola@example.com", accountLocked: true });

const pageOf = (data = [ana, beto], total = data.length) => ({ data, total, page: 1, size: 10 });

// The page opens "Por establecimiento"; these tests are about the flat list, so they switch to "Lista" first.
// The grouped view has its own page test (tests/app/dashboard/users/groupedPage.test.tsx).
const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <UsersPage />
    </QueryClientProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: "Lista" }));
  return userEvent.setup();
};

const lastCall = () => services.users.getUsersPageService.mock.calls.at(-1)?.[0];

const LOGGED_IN_ID = "u-root";

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user: makeUser({ id: LOGGED_IN_ID }) });
  useEstablishmentsStore.setState({ establishments: [] });
  services.users.getUsersPageService.mockResolvedValue(pageOf());
  services.plans.getPlansService.mockResolvedValue([]);
  services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([]);
  services.establishments.getEstablishmentsService.mockResolvedValue([]);
  services.establishments.getEstablishmentsOverviewService.mockResolvedValue([]);
  services.establishments.getEstablishmentsOverviewWithMembersService.mockResolvedValue([]);
  services.roles.getRolesService.mockResolvedValue([roleNamed("ROLE_ADMIN"), roleNamed("ROLE_WAITER")]);
});

describe("UsersPage: listado", () => {
  it("dibuja el encabezado en español, la acción 'Nuevo usuario' arriba a la derecha y la tabla", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Usuarios" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo usuario" })).toBeInTheDocument();
    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Usuario" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Estado" })).toBeInTheDocument();
    // Sin columna de ID (empujaba las acciones fuera de pantalla); el id completo queda en el tooltip del nombre
    expect(screen.queryByRole("columnheader", { name: "ID" })).not.toBeInTheDocument();
    expect(screen.getByText("Ana García").closest("div")).toHaveAttribute("title", `ID: ${ana.id}`);
    expect(screen.queryByText(/All Users|Add User|Previous|Next/)).not.toBeInTheDocument();
  });

  it("muestra el estado de la cuenta según lo que informa el backend", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([ana, beto, locked]));
    renderPage();

    await screen.findByText("ana@example.com");
    expect(screen.getByText("Verificado")).toBeInTheDocument();
    expect(screen.getByText("Email sin verificar")).toBeInTheDocument();
    expect(screen.getByText("Bloqueado")).toBeInTheDocument();
  });

  it("cada acción de la fila es un botón de ícono con nombre accesible", async () => {
    renderPage();

    await screen.findByText("ana@example.com");
    expect(screen.getByRole("button", { name: "Editar a Ana García" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar a Ana García" })).toBeInTheDocument();
  });

  it("sin usuarios muestra un estado vacío", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([], 0));
    renderPage();

    expect(await screen.findByText("Todavía no hay usuarios registrados.")).toBeInTheDocument();
  });

  it("si la carga falla muestra el error con Reintentar, y reintenta", async () => {
    // The page opens grouped, and that view asks for the "sin establecimiento" accounts first: only the flat list's first call fails.
    let failed = false;
    services.users.getUsersPageService.mockImplementation(async (params: { unassigned?: boolean }) => {
      if (!params.unassigned && !failed) {
        failed = true;
        throw new Error("Request failed");
      }
      return pageOf();
    });
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los usuarios.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();
  });
});

describe("UsersPage: paginación (la UI cuenta desde 0; el backend, desde 1)", () => {
  it("pide la página 0 de la UI al empezar y la siguiente al avanzar, y vuelve a la anterior", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([ana, beto], 25));
    const ui = renderPage();

    await screen.findByText("ana@example.com");
    expect(lastCall()).toEqual({ page: 0, size: 10, query: "" });
    expect(screen.getByText("Página 1 de 3")).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Siguiente" }));
    await screen.findByText("Página 2 de 3");
    expect(lastCall()).toEqual({ page: 1, size: 10, query: "" });

    await ui.click(screen.getByRole("button", { name: "Anterior" }));
    await screen.findByText("Página 1 de 3");
    expect(lastCall()).toEqual({ page: 0, size: 10, query: "" });
  });

  it("no muestra el paginador si todo entra en una página", async () => {
    renderPage();

    await screen.findByText("ana@example.com");
    expect(screen.queryByRole("navigation", { name: "Paginación" })).not.toBeInTheDocument();
  });
});

describe("UsersPage: búsqueda en el servidor", () => {
  it("manda el texto al backend (no filtra solo la página) y vuelve a la página 0", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([ana, beto], 25));
    const ui = renderPage();
    await screen.findByText("ana@example.com");
    await ui.click(screen.getByRole("button", { name: "Siguiente" }));
    await screen.findByText("Página 2 de 3");

    services.users.getUsersPageService.mockResolvedValue(pageOf([beto], 1));
    await ui.type(screen.getByRole("textbox", { name: "Buscar por nombre o email" }), "bet");

    await waitFor(() => expect(lastCall()).toEqual({ page: 0, size: 10, query: "bet" }));
    await waitFor(() => expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument());
    expect(screen.getByText("beto@example.com")).toBeInTheDocument();
    expect(screen.getByText(/1 usuario para «bet»/)).toBeInTheDocument();
  });

  it("espera a que se termine de escribir: una sola búsqueda, no una por letra", async () => {
    const ui = renderPage();
    await screen.findByText("ana@example.com");
    services.users.getUsersPageService.mockClear();

    await ui.type(screen.getByRole("textbox", { name: "Buscar por nombre o email" }), "garcia");

    await waitFor(() => expect(lastCall()).toEqual({ page: 0, size: 10, query: "garcia" }));
    const queries = services.users.getUsersPageService.mock.calls.map(([params]) => params.query);
    expect(queries).toEqual(["garcia"]);
  });

  it("sin resultados lo dice con el texto buscado", async () => {
    const ui = renderPage();
    await screen.findByText("ana@example.com");

    services.users.getUsersPageService.mockResolvedValue(pageOf([], 0));
    await ui.type(screen.getByRole("textbox", { name: "Buscar por nombre o email" }), "zzz");

    expect(await screen.findByText("Ningún usuario coincide con «zzz».")).toBeInTheDocument();
  });
});

describe("UsersPage: filtros que solo recortan la página cargada", () => {
  const pickRole = async (ui: ReturnType<typeof userEvent.setup>, roleName: string) => {
    await ui.click(screen.getByRole("combobox", { name: "Filtrar por rol" }));
    await ui.click(await screen.findByRole("option", { name: roleName }));
  };

  it("el filtro por rol achica la tabla sin pedir nada nuevo al backend, y lo avisa", async () => {
    const ui = renderPage();
    await screen.findByText("ana@example.com");
    expect(screen.queryByText(/solo a los usuarios de esta página/)).not.toBeInTheDocument();
    services.users.getUsersPageService.mockClear();

    await pickRole(ui, "ROLE_WAITER");

    expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument();
    expect(screen.getByText("beto@example.com")).toBeInTheDocument();
    expect(screen.getByText(/solo a los usuarios de esta página/)).toBeInTheDocument();
    expect(services.users.getUsersPageService).not.toHaveBeenCalled();
  });

  it("'Solo dueños' deja los usuarios que son dueños de algún establecimiento", async () => {
    services.establishments.getEstablishmentsService.mockResolvedValue([
      { id: 1, name: "La Parrilla", userOwnerId: "u-beto" },
    ]);
    const ui = renderPage();
    await screen.findByText("ana@example.com");

    await ui.click(screen.getByRole("combobox", { name: "Filtrar por dueños" }));
    await ui.click(await screen.findByRole("option", { name: "Solo dueños" }));

    await waitFor(() => expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument());
    expect(screen.getByText("beto@example.com")).toBeInTheDocument();
    expect(screen.getByText("La Parrilla")).toBeInTheDocument();
  });

  describe("quitar el plan asignado al dueño", () => {
    // Beto owns La Parrilla; Ana owns nothing
    const betoOwnsLaParrilla = () =>
      services.establishments.getEstablishmentsService.mockResolvedValue([{ id: 1, name: "La Parrilla", userOwnerId: "u-beto" }]);
    const subscriptionOf = (overrides: Record<string, unknown>) => ({
      id: "sub-1",
      userId: "u-beto",
      plan: { id: 3, planType: "PRO", displayName: "Pro" },
      status: "ACTIVE",
      paymentProvider: null,
      yearlyBilling: false,
      // A plan assigned by hand that covers for 10 more days: where the backend says it ends (month plus grace)
      assignedPlanCoveredUntil: daysFromNow(10),
      ...overrides,
    });

    it("un dueño con un plan asignado a mano tiene la acción; quien no es dueño, no", async () => {
      betoOwnsLaParrilla();
      services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([subscriptionOf({})]);
      renderPage();

      expect(await screen.findByRole("button", { name: "Quitar el plan asignado a Beto Pérez" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Quitar el plan asignado a Ana García" })).not.toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: /Quitar el plan asignado a/ })).toHaveLength(1);
    });

    it("confirmar manda FREE por el dueño de la fila, avisa y vuelve a pedir las suscripciones", async () => {
      betoOwnsLaParrilla();
      services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([subscriptionOf({})]);
      services.subscriptions.removeAssignedPlanService.mockResolvedValue({});
      const ui = renderPage();
      const callsBefore = () => services.subscriptions.getUsersSubscriptionsService.mock.calls.length;

      await ui.click(await screen.findByRole("button", { name: "Quitar el plan asignado a Beto Pérez" }));
      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent("Se quita el plan Pro que se le asignó a Beto Pérez");
      const before = callsBefore();
      await ui.click(within(dialog).getByRole("button", { name: "Quitar plan" }));

      await waitFor(() => expect(services.subscriptions.removeAssignedPlanService).toHaveBeenCalledWith("u-beto"));
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Se quitó el plan asignado a Beto Pérez"));
      await waitFor(() => expect(callsBefore()).toBeGreaterThan(before));
    });

    it("un plan asignado CANCELED que todavía cubre también tiene la acción, y la fila dice hasta cuándo", async () => {
      const coveredUntil = daysFromNow(4);
      betoOwnsLaParrilla();
      services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([
        subscriptionOf({ status: "CANCELED", assignedPlanCoveredUntil: coveredUntil }),
      ]);
      renderPage();

      expect(await screen.findByRole("button", { name: "Quitar el plan asignado a Beto Pérez" })).toBeInTheDocument();
      expect(screen.getByText(`Cancelado · hasta el ${formatDate(coveredUntil)}`)).toBeInTheDocument();
    });

    it("la fila de un plan asignado vigente dice hasta cuándo cubre", async () => {
      const coveredUntil = daysFromNow(10);
      betoOwnsLaParrilla();
      services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([subscriptionOf({ assignedPlanCoveredUntil: coveredUntil })]);
      renderPage();

      expect(await screen.findByText(`Asignado hasta el ${formatDate(coveredUntil)}`)).toBeInTheDocument();
    });

    const lapsedAt = daysFromNow(-3);
    it.each([
      ["cobrado por Stripe", { paymentProvider: "STRIPE", assignedPlanCoveredUntil: null }],
      ["cobrado por Mercado Pago", { paymentProvider: "MERCADO_PAGO", assignedPlanCoveredUntil: null }],
      ["Free", { plan: { id: 1, planType: "FREE", displayName: "Free" }, assignedPlanCoveredUntil: null }],
      ["asignado pero vencido, aunque la suscripción siga ACTIVE", { assignedPlanCoveredUntil: lapsedAt }],
      ["asignado CANCELED y vencido", { status: "CANCELED", assignedPlanCoveredUntil: lapsedAt }],
      ["de un backend que no manda la fecha de fin", { assignedPlanCoveredUntil: undefined }],
    ])("un dueño con un plan %s no tiene la acción de quitarlo", async (_label, overrides) => {
      betoOwnsLaParrilla();
      services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([subscriptionOf(overrides)]);
      renderPage();

      expect(await screen.findByRole("button", { name: "Editar a Beto Pérez" })).toBeInTheDocument();
      await waitFor(() => expect(services.subscriptions.getUsersSubscriptionsService).toHaveBeenCalled());
      expect(screen.queryByRole("button", { name: /Quitar el plan asignado a/ })).not.toBeInTheDocument();
    });

    it("la fila de un plan vencido dice que terminó, no que sigue cubriendo", async () => {
      betoOwnsLaParrilla();
      services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([subscriptionOf({ assignedPlanCoveredUntil: lapsedAt })]);
      renderPage();

      expect(await screen.findByText(`Terminó el ${formatDate(lapsedAt)}`)).toBeInTheDocument();
      expect(screen.queryByText(/Asignado hasta el/)).not.toBeInTheDocument();
      expect(screen.queryByText("Sin cobro")).not.toBeInTheDocument();
    });
  });

  it("si ningún usuario de la página cumple, el vacío lo aclara", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([ana]));
    const ui = renderPage();
    await screen.findByText("ana@example.com");

    await pickRole(ui, "ROLE_WAITER");

    expect(await screen.findByText("Ningún usuario de esta página cumple con los filtros.")).toBeInTheDocument();
  });
});

describe("UsersPage: editar y eliminar", () => {
  it("Editar abre el diálogo con los datos de esa fila", async () => {
    const ui = renderPage();
    await screen.findByText("beto@example.com");

    await ui.click(screen.getByRole("button", { name: "Editar a Beto Pérez" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Editar usuario" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Email")).toHaveValue("beto@example.com");
    expect(within(dialog).getByLabelText("Nombre")).toHaveValue("Beto");
  });

  it("Eliminar pide confirmación en un diálogo (no en un toast)", async () => {
    const ui = renderPage();
    await screen.findByText("beto@example.com");

    await ui.click(screen.getByRole("button", { name: "Eliminar a Beto Pérez" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Beto Pérez");
    expect(within(dialog).getByRole("button", { name: "Eliminar" })).toBeInTheDocument();
  });
});

describe("UsersPage: cambiar el rol desde la tabla", () => {
  const staffPill = (name: string) => screen.getByRole("button", { name: `Cambiar rol de ${name}` });
  const pillOf = (roleName: string) => screen.getByText(roleName).closest("[title]") as HTMLElement;
  const WHY_NOT_EDITABLE = "El rol de esta cuenta no se puede cambiar desde el panel";

  it("el rol de una cuenta del personal es un botón que abre el diálogo de esa persona", async () => {
    const ui = renderPage();
    await screen.findByText("beto@example.com");

    const pill = staffPill("Beto Pérez");
    expect(pill).toHaveTextContent("ROLE_WAITER");
    expect(pill.tagName).toBe("BUTTON");
    await ui.click(pill);

    const dialog = await screen.findByRole("dialog", { name: "Cambiar rol" });
    expect(within(dialog).getByText("Beto Pérez")).toBeInTheDocument();
    expect(within(dialog).getByText(/beto@example\.com/)).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "Mozo" })).toBeChecked();
  });

  it("se llega con el teclado: el botón entra en el orden de tabulación y Enter lo abre", async () => {
    const ui = renderPage();
    await screen.findByText("beto@example.com");

    staffPill("Beto Pérez").focus();
    expect(staffPill("Beto Pérez")).toHaveFocus();
    await ui.keyboard("{Enter}");

    expect(await screen.findByRole("dialog", { name: "Cambiar rol" })).toBeInTheDocument();
  });

  it("guardar manda el rol nuevo de ese usuario, refresca la lista y la fila muestra el rol nuevo", async () => {
    services.users.updateStaffUserService.mockResolvedValue({});
    const ui = renderPage();
    await screen.findByText("beto@example.com");
    const callsBefore = services.users.getUsersPageService.mock.calls.length;

    const cashier = { ...beto, roles: [{ ...roleNamed("ROLE_CASHIER"), id: "role-cashier" }] };
    services.users.getUsersPageService.mockResolvedValue(pageOf([ana, cashier]));
    await ui.click(staffPill("Beto Pérez"));
    const dialog = await screen.findByRole("dialog", { name: "Cambiar rol" });
    await ui.click(within(dialog).getByRole("radio", { name: "Cajero" }));
    await ui.click(within(dialog).getByRole("button", { name: "Guardar rol" }));

    await waitFor(() => expect(services.users.updateStaffUserService).toHaveBeenCalledWith("u-beto", { role: "ROLE_CASHIER" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(services.users.getUsersPageService.mock.calls.length).toBeGreaterThan(callsBefore));
    expect(await screen.findByText("ROLE_CASHIER")).toBeInTheDocument();
    expect(screen.queryByText("ROLE_WAITER")).not.toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Rol actualizado");
  });

  it("un cliente no tiene botón: el rol es un texto con el motivo en el tooltip", async () => {
    const customer = makeAdminUser({
      id: "u-cli",
      firstName: "Carla",
      lastName: "Gómez",
      email: "carla@example.com",
      roles: [{ ...roleNamed("ROLE_USER"), id: "role-user" }],
    });
    services.users.getUsersPageService.mockResolvedValue(pageOf([customer]));
    renderPage();
    await screen.findByText("carla@example.com");

    expect(screen.queryByRole("button", { name: /Cambiar rol de/ })).not.toBeInTheDocument();
    expect(screen.getByText("ROLE_USER").closest("button")).toBeNull();
    expect(pillOf("ROLE_USER")).toHaveAttribute("title", WHY_NOT_EDITABLE);
  });

  it("un rol propio (fuera de los de la plataforma) tampoco: mismo motivo en el tooltip", async () => {
    const host = makeAdminUser({
      id: "u-host",
      firstName: "Hugo",
      lastName: "Anfitrión",
      email: "hugo@example.com",
      roles: [{ ...roleNamed("ROLE_HOST"), id: "role-host" }],
    });
    services.users.getUsersPageService.mockResolvedValue(pageOf([host]));
    renderPage();
    await screen.findByText("hugo@example.com");

    expect(screen.queryByRole("button", { name: /Cambiar rol de/ })).not.toBeInTheDocument();
    expect(pillOf("ROLE_HOST")).toHaveAttribute("title", WHY_NOT_EDITABLE);
  });

  it("otro superadministrador tampoco: el rol no se cambia desde el panel y el tooltip lo dice", async () => {
    const other = makeAdminUser({
      id: "u-other-root",
      firstName: "Rosa",
      lastName: "Admin",
      email: "rosa@example.com",
      roles: [{ ...roleNamed("ROLE_SUPER_ADMIN"), id: "role-super" }],
    });
    services.users.getUsersPageService.mockResolvedValue(pageOf([other]));
    renderPage();
    await screen.findByText("rosa@example.com");

    expect(screen.queryByRole("button", { name: /Cambiar rol de/ })).not.toBeInTheDocument();
    expect(pillOf("ROLE_SUPER_ADMIN")).toHaveAttribute("title", "El rol de un superadministrador no se puede cambiar desde el panel");
  });

  it("la cuenta con la que se inició sesión no tiene botón ni siquiera con un rol del personal", async () => {
    const self = makeAdminUser({
      id: LOGGED_IN_ID,
      firstName: "Sergio",
      lastName: "Root",
      email: "root@ordernow.com",
      roles: [{ ...roleNamed("ROLE_WAITER"), id: "role-waiter" }],
    });
    services.users.getUsersPageService.mockResolvedValue(pageOf([self, beto]));
    renderPage();
    await screen.findByText("root@ordernow.com");

    // Beto sí; Sergio (yo) no
    expect(screen.getAllByRole("button", { name: /Cambiar rol de/ })).toHaveLength(1);
    expect(staffPill("Beto Pérez")).toBeInTheDocument();
    const mine = screen.getAllByText("ROLE_WAITER").map((node) => node.closest("[title]") as HTMLElement).find((node) => node.tagName !== "BUTTON");
    expect(mine).toHaveAttribute("title", "No puedes cambiar tu propio rol");
  });

  it("una cuenta con un rol del personal y otro que no lo es tampoco se puede cambiar", async () => {
    const mixed = makeAdminUser({
      id: "u-mix",
      firstName: "Mara",
      lastName: "Mixta",
      email: "mara@example.com",
      roles: [
        { ...roleNamed("ROLE_WAITER"), id: "r1" },
        { ...roleNamed("ROLE_ADMIN"), id: "r2" },
      ],
    });
    services.users.getUsersPageService.mockResolvedValue(pageOf([mixed]));
    renderPage();
    await screen.findByText("mara@example.com");

    expect(screen.queryByRole("button", { name: /Cambiar rol de/ })).not.toBeInTheDocument();
  });

  describe("el rol de un dueño", () => {
    const pillOfOwner = (name: string) => screen.getByRole("button", { name: `Cambiar rol de ${name}` });
    const multiAdmin = makeAdminUser({
      id: "u-multi",
      firstName: "Marta",
      lastName: "Multi",
      email: "marta@example.com",
      roles: [{ ...roleNamed("ROLE_MULTI_ADMIN"), id: "role-multi" }],
    });

    it("ROLE_ADMIN y ROLE_MULTI_ADMIN son botones con lápiz y abren el diálogo de dueños de esa persona", async () => {
      services.users.getUsersPageService.mockResolvedValue(pageOf([ana, multiAdmin]));
      const ui = renderPage();
      await screen.findByText("ana@example.com");

      for (const [name, roleName] of [
        ["Ana García", "ROLE_ADMIN"],
        ["Marta Multi", "ROLE_MULTI_ADMIN"],
      ]) {
        const pill = pillOfOwner(name);
        expect(pill.tagName).toBe("BUTTON");
        expect(pill).toHaveTextContent(roleName);
        expect(pill.querySelector("svg.lucide-pencil")).not.toBeNull();
      }

      await ui.click(pillOfOwner("Ana García"));
      const dialog = await screen.findByRole("dialog", { name: "Cambiar rol" });
      expect(within(dialog).getByText("Ana García")).toBeInTheDocument();
      expect(within(dialog).getByText(/ana@example\.com/)).toBeInTheDocument();
      expect(within(dialog).getAllByRole("radio")).toHaveLength(2);
      expect(within(dialog).getByRole("radio", { name: "Administrador" })).toBeChecked();
      expect(within(dialog).queryByRole("radio", { name: "Mozo" })).not.toBeInTheDocument();
    });

    it("se llega con el teclado: el botón entra en el orden de tabulación y Enter lo abre", async () => {
      const ui = renderPage();
      await screen.findByText("ana@example.com");

      pillOfOwner("Ana García").focus();
      expect(pillOfOwner("Ana García")).toHaveFocus();
      await ui.keyboard("{Enter}");

      expect(await screen.findByRole("dialog", { name: "Cambiar rol" })).toBeInTheDocument();
    });

    it("guardar manda { role } de ese dueño, refresca la lista y la fila muestra el rol nuevo", async () => {
      services.users.updateOwnerRoleService.mockResolvedValue({});
      const ui = renderPage();
      await screen.findByText("ana@example.com");
      const callsBefore = services.users.getUsersPageService.mock.calls.length;

      const promoted = { ...ana, roles: [{ ...roleNamed("ROLE_MULTI_ADMIN"), id: "role-multi" }] };
      services.users.getUsersPageService.mockResolvedValue(pageOf([promoted, beto]));
      await ui.click(pillOfOwner("Ana García"));
      const dialog = await screen.findByRole("dialog", { name: "Cambiar rol" });
      await ui.click(within(dialog).getByRole("radio", { name: "Multiadministrador" }));
      await ui.click(within(dialog).getByRole("button", { name: "Guardar rol" }));

      await waitFor(() => expect(services.users.updateOwnerRoleService).toHaveBeenCalledWith("u-ana", { role: "ROLE_MULTI_ADMIN" }));
      expect(services.users.updateStaffUserService).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(services.users.getUsersPageService.mock.calls.length).toBeGreaterThan(callsBefore));
      expect(await screen.findByText("ROLE_MULTI_ADMIN")).toBeInTheDocument();
      expect(screen.queryByText("ROLE_ADMIN")).not.toBeInTheDocument();
      expect(toast.success).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith("Rol actualizado");
    });

    it("un multiadministrador con varios establecimientos no puede bajar a Administrador: la opción sale deshabilitada", async () => {
      services.users.getUsersPageService.mockResolvedValue(pageOf([multiAdmin]));
      services.establishments.getEstablishmentsOverviewService.mockResolvedValue(
        [1, 2, 3].map((id) => makeOverview({ id, name: `Local ${id}`, owner: makeOverviewOwner({ id: "u-multi" }) }))
      );
      const ui = renderPage();
      await screen.findByText("marta@example.com");

      await ui.click(pillOfOwner("Marta Multi"));
      const dialog = await screen.findByRole("dialog", { name: "Cambiar rol" });

      await waitFor(() => expect(within(dialog).getByRole("radio", { name: "Administrador" })).toBeDisabled());
      expect(within(dialog).getByText(/Este dueño tiene 3 establecimientos/)).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Guardar rol" })).toBeDisabled();
    });

    it("el dueño que inició sesión no tiene botón (nadie cambia su propio rol)", async () => {
      const self = makeAdminUser({
        id: LOGGED_IN_ID,
        firstName: "Sergio",
        lastName: "Root",
        email: "root@ordernow.com",
        roles: [{ ...roleNamed("ROLE_MULTI_ADMIN"), id: "role-multi" }],
      });
      services.users.getUsersPageService.mockResolvedValue(pageOf([self, ana]));
      renderPage();
      await screen.findByText("root@ordernow.com");

      expect(screen.getAllByRole("button", { name: /Cambiar rol de/ })).toHaveLength(1);
      expect(pillOfOwner("Ana García")).toBeInTheDocument();
      expect(screen.getByText("ROLE_MULTI_ADMIN").closest("[title]")).toHaveAttribute("title", "No puedes cambiar tu propio rol");
    });

    it("un dueño con otro rol además (mixto) no se puede cambiar", async () => {
      const mixed = makeAdminUser({
        id: "u-mix2",
        firstName: "Nora",
        lastName: "Mixta",
        email: "nora@example.com",
        roles: [
          { ...roleNamed("ROLE_ADMIN"), id: "r1" },
          { ...roleNamed("ROLE_MULTI_ADMIN"), id: "r2" },
        ],
      });
      services.users.getUsersPageService.mockResolvedValue(pageOf([mixed]));
      renderPage();
      await screen.findByText("nora@example.com");

      expect(screen.queryByRole("button", { name: /Cambiar rol de/ })).not.toBeInTheDocument();
      expect(screen.getByText("ROLE_ADMIN").closest("[title]")).toHaveAttribute("title", WHY_NOT_EDITABLE);
    });
  });

  it("el resto de la fila sigue igual: Editar y Eliminar se mantienen junto al rol", async () => {
    renderPage();
    await screen.findByText("beto@example.com");

    expect(staffPill("Beto Pérez")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar a Beto Pérez" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar a Beto Pérez" })).toBeInTheDocument();
  });
});
