import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const services = vi.hoisted(() => ({
  users: { getUsersPageService: vi.fn(), updateStaffUserService: vi.fn(), updateOwnerRoleService: vi.fn(), updateUserService: vi.fn() },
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
import { MULTI_OWNER_HINT } from "@/modules/admin/components/users/GroupedUsersTable";
import { formatDate } from "@/modules/admin/utils/establishmentDetail";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import { useAuthStore } from "@/modules/auth/store/auth";
import { makeUser, roleNamed } from "../../../helpers/auth";
import {
  makeMember,
  makeMemberPlan,
  makeOverviewOwner,
  makeOverviewWithMembers,
  makeOwnerMember,
  memberRole,
} from "../../../helpers/establishments";
import { daysFromNow } from "../../../helpers/subscriptions";
import { makeAdminUser } from "../../../helpers/users";

const LOGGED_IN_ID = "u-root";

// La Parrilla: su dueño Juan (ROLE_ADMIN, un plan Pro asignado a mano que cubre hasta dentro de 10 días) y dos del personal
const COVERED_UNTIL = daysFromNow(10);
const juan = makeOwnerMember({
  id: "u-juan",
  firstName: "Juan",
  lastName: "Pérez",
  email: "juan@laparrilla.com",
  plan: makeMemberPlan({ assignedPlanCoveredUntil: COVERED_UNTIL }),
});
const ana = makeMember({ id: "u-ana", firstName: "Ana", lastName: "García", email: "ana@example.com" });
const beto = makeMember({
  id: "u-beto",
  firstName: "Beto",
  lastName: "Soto",
  email: "beto@example.com",
  isEmailVerified: false,
  roles: [memberRole("ROLE_CASHIER")],
});
// Marta es MULTI_ADMIN y tiene tres locales: es miembro de cada uno
const marta = makeOwnerMember({
  id: "u-marta",
  firstName: "Marta",
  lastName: "Multi",
  email: "marta@example.com",
  roles: [memberRole("ROLE_MULTI_ADMIN", 2)],
  plan: makeMemberPlan({ planType: "ENTERPRISE", displayName: "Enterprise" }),
});
const lola = makeMember({ id: "u-lola", firstName: "Lola", lastName: "Ruiz", email: "lola@example.com", accountEnabled: false, roles: [memberRole("ROLE_TICKET_HANDLER")] });

const ownerOf = (member: typeof juan) =>
  makeOverviewOwner({ id: member.id, firstName: member.firstName, lastName: member.lastName, email: member.email });

const overview = [
  makeOverviewWithMembers({ id: 1, name: "La Parrilla", city: "La Plata", owner: ownerOf(juan), members: [juan, ana, beto] }),
  makeOverviewWithMembers({ id: 2, name: "Sushi Centro", city: "Rosario", owner: ownerOf(marta), members: [marta, lola] }),
  makeOverviewWithMembers({ id: 3, name: "Sushi Norte", city: "Salta", owner: ownerOf(marta), members: [marta] }),
  makeOverviewWithMembers({ id: 4, name: "Sushi Sur", city: "Mendoza", owner: ownerOf(marta), members: [marta] }),
];

const carla = makeAdminUser({ id: "u-carla", firstName: "Carla", lastName: "Gómez", email: "carla@example.com", roles: [{ ...roleNamed("ROLE_USER"), id: "role-user" }] });
const rosa = makeAdminUser({ id: "u-rosa", firstName: "Rosa", lastName: "Admin", email: "rosa@example.com", roles: [{ ...roleNamed("ROLE_SUPER_ADMIN"), id: "role-super" }] });
const dani = makeAdminUser({
  id: "u-dani",
  firstName: "Dani",
  lastName: "Baja",
  email: "dani@example.com",
  accountEnabled: false,
  roles: [{ ...roleNamed("ROLE_WAITER"), id: "role-waiter" }],
});
const unassignedUsers = [carla, rosa, dani];

const pageOf = (data = unassignedUsers, total = data.length) => ({ data, total, page: 1, size: 10 });

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <UsersPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const unassignedCalls = () => services.users.getUsersPageService.mock.calls.map(([params]) => params).filter((params) => params.unassigned);
const lastUnassignedCall = () => unassignedCalls().at(-1);

const groupToggle = (name: string) => screen.getByRole("button", { name: `Usuarios de ${name}` });
const unassignedToggle = () => screen.getByRole("button", { name: "Usuarios sin establecimiento" });
const searchBox = () => screen.getByRole("textbox", { name: "Buscar por nombre o email" });

/** Opens the groups by name and waits for the overview to be on screen. */
const openGroups = async (ui: ReturnType<typeof userEvent.setup>, ...names: string[]) => {
  await screen.findByRole("button", { name: `Usuarios de ${names[0]}` });
  for (const name of names) await ui.click(groupToggle(name));
};

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user: makeUser({ id: LOGGED_IN_ID }) });
  useEstablishmentsStore.setState({ establishments: [] });
  services.users.getUsersPageService.mockImplementation(async (params: { unassigned?: boolean }) =>
    params.unassigned ? pageOf() : pageOf([makeAdminUser({ id: "u-flat", firstName: "Fiona", lastName: "Plana", email: "fiona@example.com" })])
  );
  // Only the "Lista" view asks for the plans (the grouped one has nothing to offer them to): nothing reads what comes back.
  services.plans.getPlansService.mockResolvedValue([]);
  services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([]);
  services.establishments.getEstablishmentsService.mockResolvedValue([]);
  services.establishments.getEstablishmentsOverviewService.mockResolvedValue([]);
  services.establishments.getEstablishmentsOverviewWithMembersService.mockResolvedValue(overview);
  services.roles.getRolesService.mockResolvedValue([roleNamed("ROLE_ADMIN"), roleNamed("ROLE_WAITER"), roleNamed("ROLE_CASHIER")]);
});

describe("UsersPage: vista por establecimiento", () => {
  it("abre por establecimiento, con los grupos cerrados y 'Sin establecimiento' al final", async () => {
    renderPage();

    expect(screen.getByRole("button", { name: "Por establecimiento" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Lista" })).toHaveAttribute("aria-pressed", "false");
    expect(await screen.findByText("La Parrilla")).toBeInTheDocument();

    for (const name of ["La Parrilla", "Sushi Centro", "Sushi Norte", "Sushi Sur"]) {
      expect(groupToggle(name)).toHaveAttribute("aria-expanded", "false");
    }
    expect(unassignedToggle()).toHaveAttribute("aria-expanded", "false");
    // Cerrados: no se ve ninguna persona
    expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument();
    const toggles = screen.getAllByRole("button", { name: /^Usuarios (de|sin)/ });
    expect(toggles.at(-1)).toBe(unassignedToggle());
  });

  it("cada establecimiento dice cuántas personas tiene y de dónde es y quién es su dueño", async () => {
    renderPage();

    await screen.findByText("La Parrilla");
    const row = groupToggle("La Parrilla").closest("tr") as HTMLElement;
    expect(within(row).getByText("3 personas")).toBeInTheDocument();
    expect(within(row).getByText("La Plata · Juan Pérez")).toBeInTheDocument();
    expect(within(groupToggle("Sushi Norte").closest("tr") as HTMLElement).getByText("1 persona")).toBeInTheDocument();
    // La fila del grupo no tiene acciones
    expect(within(row).queryByRole("button", { name: /Editar|Eliminar|Quitar el plan/ })).not.toBeInTheDocument();
  });

  it("no pide la lista plana mientras se ve la vista por establecimiento", async () => {
    renderPage();

    await screen.findByText("La Parrilla");

    expect(services.users.getUsersPageService.mock.calls.every(([params]) => params.unassigned === true)).toBe(true);
    expect(services.establishments.getEstablishmentsOverviewWithMembersService).toHaveBeenCalledTimes(1);
    expect(services.establishments.getEstablishmentsService).not.toHaveBeenCalled();
  });

  it("abre y cierra un grupo con el chevron, con aria-expanded y aria-controls, y también con el teclado", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    const toggle = groupToggle("La Parrilla");
    await ui.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();
    const controlled = (toggle.getAttribute("aria-controls") ?? "").split(" ");
    expect(controlled).toHaveLength(3);
    for (const id of controlled) expect(document.getElementById(id)).not.toBeNull();

    toggle.focus();
    await ui.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument();

    await ui.keyboard(" ");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
  });

  it("también abre con un clic en la fila del grupo, una sola vez", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await ui.click(screen.getByText("La Plata · Juan Pérez"));

    expect(groupToggle("La Parrilla")).toHaveAttribute("aria-expanded", "true");
  });

  it("dentro del grupo el dueño va primero, con la insignia 'Dueño', y después el personal", async () => {
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");

    const emails = ["juan@laparrilla.com", "ana@example.com", "beto@example.com"];
    const rows = await Promise.all(emails.map(async (email) => (await screen.findByText(email)).closest("tr") as HTMLElement));
    expect(rows[0].compareDocumentPosition(rows[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(rows[1].compareDocumentPosition(rows[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(rows[0]).getByText("Dueño")).toBeInTheDocument();
    expect(within(rows[1]).queryByText("Dueño")).not.toBeInTheDocument();
  });

  it("las filas tienen las mismas celdas que la lista: roles, plan (solo el dueño), estado y acciones", async () => {
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");

    const owner = (await screen.findByText("juan@laparrilla.com")).closest("tr") as HTMLElement;
    expect(within(owner).getByText("ROLE_ADMIN")).toBeInTheDocument();
    expect(within(owner).getByText("Pro")).toBeInTheDocument();
    expect(within(owner).getByText(`Asignado hasta el ${formatDate(COVERED_UNTIL)}`)).toBeInTheDocument();
    expect(within(owner).getByText("Verificado")).toBeInTheDocument();
    expect(within(owner).getByRole("button", { name: "Quitar el plan asignado a Juan Pérez" })).toBeInTheDocument();
    expect(within(owner).getByRole("button", { name: "Editar a Juan Pérez" })).toBeInTheDocument();
    expect(within(owner).getByRole("button", { name: "Eliminar a Juan Pérez" })).toBeInTheDocument();

    const staff = screen.getByText("beto@example.com").closest("tr") as HTMLElement;
    expect(within(staff).getByText("ROLE_CASHIER")).toBeInTheDocument();
    expect(within(staff).getByText("Email sin verificar")).toBeInTheDocument();
    expect(within(staff).getByText("—")).toBeInTheDocument();
    expect(within(staff).queryByRole("button", { name: /Quitar el plan/ })).not.toBeInTheDocument();
    expect(within(staff).getByRole("button", { name: "Editar a Beto Soto" })).toBeInTheDocument();
    expect(within(staff).getByRole("button", { name: "Eliminar a Beto Soto" })).toBeInTheDocument();
    // El id completo queda en el tooltip del nombre, como en la lista
    expect(within(staff).getByText("Beto Soto").closest("div")).toHaveAttribute("title", "ID: u-beto");
  });

  it("'Expandir todo' abre todos los grupos y 'Contraer todo' los cierra; cada uno se deshabilita cuando no haría nada", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    const expandAll = screen.getByRole("button", { name: "Expandir todo" });
    const collapseAll = screen.getByRole("button", { name: "Contraer todo" });

    expect(expandAll).toBeEnabled();
    expect(collapseAll).toBeDisabled();

    await ui.click(expandAll);
    for (const name of ["La Parrilla", "Sushi Centro", "Sushi Norte", "Sushi Sur"]) {
      expect(groupToggle(name)).toHaveAttribute("aria-expanded", "true");
    }
    expect(unassignedToggle()).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText("carla@example.com")).toBeInTheDocument();
    expect(expandAll).toBeDisabled();
    expect(collapseAll).toBeEnabled();

    await ui.click(collapseAll);
    expect(groupToggle("La Parrilla")).toHaveAttribute("aria-expanded", "false");
    expect(unassignedToggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument();
    expect(collapseAll).toBeDisabled();
  });
});

describe("UsersPage: el dueño de varios establecimientos", () => {
  it("aparece en cada uno de sus establecimientos, con la insignia 'Dueño de 3 establecimientos' y el aviso en el tooltip", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    await ui.click(screen.getByRole("button", { name: "Expandir todo" }));

    const rows = await screen.findAllByText("marta@example.com");
    expect(rows).toHaveLength(3);
    for (const email of rows) {
      const row = email.closest("tr") as HTMLElement;
      const badge = within(row).getByText("Dueño de 3 establecimientos").closest("span") as HTMLElement;
      expect(badge).toHaveAttribute("title", MULTI_OWNER_HINT);
      expect(row).toHaveAttribute("title", MULTI_OWNER_HINT);
      expect(within(row).queryByText("Dueño")).not.toBeInTheDocument();
    }
    // Juan tiene un solo local: solo "Dueño", sin aviso
    const juanRow = screen.getByText("juan@laparrilla.com").closest("tr") as HTMLElement;
    expect(within(juanRow).getByText("Dueño")).toBeInTheDocument();
    expect(juanRow).not.toHaveAttribute("title");
  });

  it("la cuenta de establecimientos sale de todo el overview aunque solo se vea un grupo abierto", async () => {
    const ui = renderPage();
    await openGroups(ui, "Sushi Norte");

    expect(await screen.findByText("Dueño de 3 establecimientos")).toBeInTheDocument();
  });

  it("eliminarlo avisa que es dueño de 3 establecimientos (cuenta completa), igual que desde la lista", async () => {
    const ui = renderPage();
    await openGroups(ui, "Sushi Norte");

    await ui.click(await screen.findByRole("button", { name: "Eliminar a Marta Multi" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Marta Multi");
    expect(dialog).toHaveTextContent("es dueño de 3 establecimientos");
  });
});

describe("UsersPage: acciones desde una fila anidada", () => {
  it("el rol de una cuenta del personal abre el diálogo de esa persona, y guardar refresca el overview con miembros", async () => {
    services.users.updateStaffUserService.mockResolvedValue({});
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");
    const callsBefore = services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length;

    const cashier = { ...beto, roles: [memberRole("ROLE_WAITER")] };
    services.establishments.getEstablishmentsOverviewWithMembersService.mockResolvedValue([
      makeOverviewWithMembers({ id: 1, name: "La Parrilla", city: "La Plata", owner: ownerOf(juan), members: [juan, ana, cashier] }),
      ...overview.slice(1),
    ]);
    await ui.click(await screen.findByRole("button", { name: "Cambiar rol de Beto Soto" }));
    const dialog = await screen.findByRole("dialog", { name: "Cambiar rol" });
    expect(within(dialog).getByText("Beto Soto")).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "Cajero" })).toBeChecked();
    await ui.click(within(dialog).getByRole("radio", { name: "Mozo" }));
    await ui.click(within(dialog).getByRole("button", { name: "Guardar rol" }));

    await waitFor(() => expect(services.users.updateStaffUserService).toHaveBeenCalledWith("u-beto", { role: "ROLE_WAITER" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length).toBeGreaterThan(callsBefore)
    );
    await waitFor(() => expect(within(screen.getByText("beto@example.com").closest("tr") as HTMLElement).queryByText("ROLE_CASHIER")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Rol actualizado");
  });

  it("el rol de un dueño abre el diálogo de dueños con las dos opciones", async () => {
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");

    await ui.click(await screen.findByRole("button", { name: "Cambiar rol de Juan Pérez" }));

    const dialog = await screen.findByRole("dialog", { name: "Cambiar rol" });
    expect(within(dialog).getAllByRole("radio")).toHaveLength(2);
    expect(within(dialog).getByRole("radio", { name: "Administrador" })).toBeChecked();
    expect(within(dialog).queryByRole("radio", { name: "Mozo" })).not.toBeInTheDocument();
  });

  it("guardar el rol de un dueño manda el id de esa cuenta y refresca el overview con miembros", async () => {
    services.users.updateOwnerRoleService.mockResolvedValue({});
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");
    const callsBefore = services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length;

    await ui.click(await screen.findByRole("button", { name: "Cambiar rol de Juan Pérez" }));
    const dialog = await screen.findByRole("dialog", { name: "Cambiar rol" });
    await ui.click(within(dialog).getByRole("radio", { name: "Multiadministrador" }));
    await ui.click(within(dialog).getByRole("button", { name: "Guardar rol" }));

    await waitFor(() => expect(services.users.updateOwnerRoleService).toHaveBeenCalledWith("u-juan", { role: "ROLE_MULTI_ADMIN" }));
    await waitFor(() =>
      expect(services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length).toBeGreaterThan(callsBefore)
    );
  });

  it("Editar abre el diálogo con los datos de esa persona y guardar refresca las listas", async () => {
    services.users.updateUserService.mockResolvedValue({});
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");
    const callsBefore = services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length;

    await ui.click(await screen.findByRole("button", { name: "Editar a Beto Soto" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Editar usuario" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Email")).toHaveValue("beto@example.com");
    expect(within(dialog).getByLabelText("Nombre")).toHaveValue("Beto");

    await ui.clear(within(dialog).getByLabelText("Nombre"));
    await ui.type(within(dialog).getByLabelText("Nombre"), "Alberto");
    await ui.click(within(dialog).getByRole("button", { name: /Guardar/ }));

    await waitFor(() => expect(services.users.updateUserService).toHaveBeenCalledTimes(1));
    expect(services.users.updateUserService.mock.calls[0][0]).toEqual({ id: "u-beto", firstName: "Alberto", lastName: "Soto", phoneNumber: null });
    await waitFor(() =>
      expect(services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length).toBeGreaterThan(callsBefore)
    );
    await waitFor(() => expect(unassignedCalls().length).toBeGreaterThan(1));
  });

  it("Eliminar pide confirmación en un diálogo", async () => {
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");

    await ui.click(await screen.findByRole("button", { name: "Eliminar a Ana García" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Ana García");
    expect(within(dialog).getByRole("button", { name: "Eliminar" })).toBeInTheDocument();
  });

  it("Quitar el plan asignado pide confirmación con el plan que vino con el establecimiento, y confirmar manda FREE y refresca", async () => {
    services.subscriptions.removeAssignedPlanService.mockResolvedValue({});
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");
    const callsBefore = services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length;

    await ui.click(await screen.findByRole("button", { name: "Quitar el plan asignado a Juan Pérez" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Se quita el plan Pro que se le asignó a Juan Pérez");
    await ui.click(within(dialog).getByRole("button", { name: "Quitar plan" }));

    await waitFor(() => expect(services.subscriptions.removeAssignedPlanService).toHaveBeenCalledWith("u-juan"));
    await waitFor(() =>
      expect(services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length).toBeGreaterThan(callsBefore)
    );
  });

  it("un plan asignado CANCELED que todavía cubre hasta fin de mes sí tiene la acción, y la fila dice hasta cuándo", async () => {
    const coveredUntil = daysFromNow(4);
    services.establishments.getEstablishmentsOverviewWithMembersService.mockResolvedValue([
      makeOverviewWithMembers({
        id: 1,
        name: "La Parrilla",
        owner: ownerOf(juan),
        members: [{ ...juan, plan: makeMemberPlan({ status: "CANCELED", assignedPlanCoveredUntil: coveredUntil }) }],
      }),
    ]);
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");

    const row = (await screen.findByText("juan@laparrilla.com")).closest("tr") as HTMLElement;
    expect(within(row).getByText(`Cancelado · hasta el ${formatDate(coveredUntil)}`)).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Quitar el plan asignado a Juan Pérez" })).toBeInTheDocument();
  });

  const lapsedAt = daysFromNow(-3);
  it.each([
    ["cobrado por Stripe", makeMemberPlan({ paymentProvider: "STRIPE" }), "Stripe"],
    ["Free", makeMemberPlan({ planType: "FREE", displayName: "Free" }), "Free"],
    ["asignado pero vencido, aunque la suscripción siga ACTIVE", makeMemberPlan({ assignedPlanCoveredUntil: lapsedAt }), `Terminó el ${formatDate(lapsedAt)}`],
    ["asignado CANCELED y vencido", makeMemberPlan({ status: "CANCELED", assignedPlanCoveredUntil: lapsedAt }), `Terminó el ${formatDate(lapsedAt)}`],
    ["de un backend que no manda la fecha de fin", { ...makeMemberPlan(), assignedPlanCoveredUntil: undefined }, "Sin cobro"],
  ])("un dueño con un plan %s no tiene la acción de quitarlo", async (_label, plan, detail) => {
    services.establishments.getEstablishmentsOverviewWithMembersService.mockResolvedValue([
      makeOverviewWithMembers({ id: 1, name: "La Parrilla", owner: ownerOf(juan), members: [{ ...juan, plan }] }),
    ]);
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");

    const row = (await screen.findByText("juan@laparrilla.com")).closest("tr") as HTMLElement;
    expect(within(row).getByText(detail)).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Editar a Juan Pérez" })).toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: /Quitar el plan/ })).not.toBeInTheDocument();
  });

  it("un plan que no está en buen estado se ve en la fila, como en la lista", async () => {
    services.establishments.getEstablishmentsOverviewWithMembersService.mockResolvedValue([
      makeOverviewWithMembers({
        id: 1,
        name: "La Parrilla",
        owner: ownerOf(juan),
        members: [{ ...juan, plan: makeMemberPlan({ status: "PAST_DUE", paymentProvider: "MERCADO_PAGO" }) }],
      }),
    ]);
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");

    const row = (await screen.findByText("juan@laparrilla.com")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Pro")).toBeInTheDocument();
    expect(within(row).getByText("Pago vencido")).toBeInTheDocument();
  });

  it("el dueño que inició sesión no tiene botón de rol (nadie cambia su propio rol)", async () => {
    useAuthStore.setState({ user: makeUser({ id: "u-juan" }) });
    const ui = renderPage();
    await openGroups(ui, "La Parrilla");

    await screen.findByText("juan@laparrilla.com");
    expect(screen.queryByRole("button", { name: "Cambiar rol de Juan Pérez" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cambiar rol de Beto Soto" })).toBeInTheDocument();
  });
});

describe("UsersPage: búsqueda y filtros en la vista por establecimiento", () => {
  it("al buscar se abren solos los grupos con coincidencias y se ocultan los demás", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await ui.type(searchBox(), "ana");

    await waitFor(() => expect(groupToggle("La Parrilla")).toHaveAttribute("aria-expanded", "true"));
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
    // Sin coincidencias: ni el resto de la Parrilla ni los otros establecimientos
    expect(screen.queryByText("juan@laparrilla.com")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Usuarios de Sushi Centro" })).not.toBeInTheDocument();
    // El grupo dice cuántas personas coinciden del total
    expect(within(groupToggle("La Parrilla").closest("tr") as HTMLElement).getByText("1 de 3 personas")).toBeInTheDocument();
  });

  it("se puede cerrar un grupo durante la búsqueda, y al borrarla vuelve a como estaba", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    await ui.type(searchBox(), "ana");
    await waitFor(() => expect(groupToggle("La Parrilla")).toHaveAttribute("aria-expanded", "true"));

    await ui.click(groupToggle("La Parrilla"));
    expect(groupToggle("La Parrilla")).toHaveAttribute("aria-expanded", "false");

    await ui.clear(searchBox());
    await waitFor(() => expect(screen.getByRole("button", { name: "Usuarios de Sushi Centro" })).toBeInTheDocument());
    expect(groupToggle("La Parrilla")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument();
  });

  it("el dueño de varios locales aparece en todos los grupos donde coincide", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await ui.type(searchBox(), "marta");

    await waitFor(() => expect(screen.getAllByText("marta@example.com")).toHaveLength(3));
    expect(screen.queryByRole("button", { name: "Usuarios de La Parrilla" })).not.toBeInTheDocument();
  });

  it("sin coincidencias lo dice, y 'Sin establecimiento' sigue estando al final", async () => {
    services.users.getUsersPageService.mockImplementation(async () => pageOf([], 0));
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await ui.type(searchBox(), "zzz");

    expect(await screen.findByText("Ningún usuario de los establecimientos coincide con la búsqueda o los filtros.")).toBeInTheDocument();
    expect(unassignedToggle()).toBeInTheDocument();
    expect(within(unassignedToggle().closest("tr") as HTMLElement).getByText("0 cuentas")).toBeInTheDocument();
  });

  const pickOption = async (ui: ReturnType<typeof userEvent.setup>, filter: string, option: string) => {
    await ui.click(screen.getByRole("combobox", { name: filter }));
    await ui.click(await screen.findByRole("option", { name: option }));
  };

  it("el filtro por rol deja los grupos con alguien de ese rol, sin volver a pedir nada al servidor de establecimientos", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    const callsBefore = services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length;

    await pickOption(ui, "Filtrar por rol", "ROLE_CASHIER");

    await waitFor(() => expect(screen.queryByRole("button", { name: "Usuarios de Sushi Centro" })).not.toBeInTheDocument());
    expect(groupToggle("La Parrilla")).toBeInTheDocument();
    expect(services.establishments.getEstablishmentsOverviewWithMembersService.mock.calls.length).toBe(callsBefore);
    // No se abren solos: el filtro, a diferencia de la búsqueda, no abre grupos
    expect(groupToggle("La Parrilla")).toHaveAttribute("aria-expanded", "false");
  });

  it("el filtro por estado deja solo las cuentas de ese estado", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await pickOption(ui, "Filtrar por estado", "Email sin verificar");
    await ui.click(screen.getByRole("button", { name: "Expandir todo" }));

    expect(await screen.findByText("beto@example.com")).toBeInTheDocument();
    expect(screen.queryByText("ana@example.com")).not.toBeInTheDocument();
    expect(screen.queryByText("juan@laparrilla.com")).not.toBeInTheDocument();
  });

  it("los filtros de rol y estado también recortan la página cargada de 'Sin establecimiento'", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    await ui.click(unassignedToggle());
    expect(await screen.findByText("carla@example.com")).toBeInTheDocument();

    await pickOption(ui, "Filtrar por estado", "Deshabilitado");

    await waitFor(() => expect(screen.queryByText("carla@example.com")).not.toBeInTheDocument());
    expect(screen.getByText("dani@example.com")).toBeInTheDocument();
  });

  it("avisa que los filtros solo recortan la página cargada de 'Sin establecimiento' cuando esa lista tiene más de una página", async () => {
    services.users.getUsersPageService.mockImplementation(async () => pageOf(unassignedUsers, 25));
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    expect(screen.queryByText(/solo a la página que se está viendo/)).not.toBeInTheDocument();

    await pickOption(ui, "Filtrar por rol", "ROLE_WAITER");

    expect(await screen.findByText(/en «Sin establecimiento» se aplican solo a la página que se está viendo/)).toBeInTheDocument();
  });

  it("no avisa nada si todo cabe en una página: los filtros ven todo", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await pickOption(ui, "Filtrar por rol", "ROLE_WAITER");

    await waitFor(() => expect(screen.queryByRole("button", { name: "Usuarios de Sushi Centro" })).not.toBeInTheDocument());
    expect(screen.queryByText(/solo a la página que se está viendo/)).not.toBeInTheDocument();
  });

  it("'Limpiar' borra la búsqueda y los filtros", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    await pickOption(ui, "Filtrar por estado", "Deshabilitado");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Usuarios de Sushi Norte" })).not.toBeInTheDocument());

    await ui.click(screen.getByRole("button", { name: "Limpiar" }));

    expect(await screen.findByRole("button", { name: "Usuarios de Sushi Norte" })).toBeInTheDocument();
    expect(searchBox()).toHaveValue("");
  });
});

describe("UsersPage: 'Sin establecimiento'", () => {
  it("cerrado dice cuántas cuentas hay en total y no muestra ninguna", async () => {
    services.users.getUsersPageService.mockImplementation(async () => pageOf(unassignedUsers, 23));
    renderPage();

    await screen.findByText("La Parrilla");

    expect(await within(unassignedToggle().closest("tr") as HTMLElement).findByText("23 cuentas")).toBeInTheDocument();
    expect(screen.queryByText("carla@example.com")).not.toBeInTheDocument();
    expect(unassignedCalls()[0]).toEqual({ page: 0, size: 10, query: "", unassigned: true });
  });

  it("abierto muestra clientes, superadministradores y personal dado de baja, con las mismas acciones que la lista", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await ui.click(unassignedToggle());

    const customer = (await screen.findByText("carla@example.com")).closest("tr") as HTMLElement;
    expect(within(customer).getByText("ROLE_USER")).toBeInTheDocument();
    expect(within(customer).getByRole("button", { name: "Editar a Carla Gómez" })).toBeInTheDocument();
    expect(within(customer).getByRole("button", { name: "Eliminar a Carla Gómez" })).toBeInTheDocument();
    expect(within(customer).queryByRole("button", { name: /Quitar el plan/ })).not.toBeInTheDocument();
    expect(screen.getByText("rosa@example.com")).toBeInTheDocument();
    // El personal dado de baja conserva lo que dice la pastilla de estado de siempre
    const deactivated = screen.getByText("dani@example.com").closest("tr") as HTMLElement;
    expect(within(deactivated).getByText("Deshabilitado")).toBeInTheDocument();
    expect(within(deactivated).getByRole("button", { name: "Cambiar rol de Dani Baja" })).toBeInTheDocument();
  });

  it("el rol de una cuenta sin establecimiento abre el mismo diálogo, y un cliente no tiene botón", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    await ui.click(unassignedToggle());
    await screen.findByText("carla@example.com");

    expect(within(screen.getByText("carla@example.com").closest("tr") as HTMLElement).queryByRole("button", { name: /Cambiar rol de/ })).not.toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Cambiar rol de Dani Baja" }));

    const dialog = await screen.findByRole("dialog", { name: "Cambiar rol" });
    expect(within(dialog).getByText("Dani Baja")).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "Mozo" })).toBeChecked();
  });

  it("pagina con su propio paginador: la página 0 de la UI es la 1 del backend, y la siguiente pide la 1", async () => {
    services.users.getUsersPageService.mockImplementation(async (params: { page: number }) =>
      params.page === 0 ? pageOf([carla, rosa], 25) : pageOf([dani], 25)
    );
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    // Cerrado no hay paginador
    expect(screen.queryByRole("navigation", { name: "Paginación" })).not.toBeInTheDocument();

    await ui.click(unassignedToggle());
    expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument();
    expect(lastUnassignedCall()).toEqual({ page: 0, size: 10, query: "", unassigned: true });

    await ui.click(screen.getByRole("button", { name: "Siguiente" }));

    await screen.findByText("Página 2 de 3");
    expect(lastUnassignedCall()).toEqual({ page: 1, size: 10, query: "", unassigned: true });
    expect(await screen.findByText("dani@example.com")).toBeInTheDocument();
    expect(screen.queryByText("carla@example.com")).not.toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Anterior" }));
    await screen.findByText("Página 1 de 3");
    expect(lastUnassignedCall()).toEqual({ page: 0, size: 10, query: "", unassigned: true });
  });

  it("con texto busca en el servidor (solo las cuentas sin establecimiento), vuelve a la página 0 y abre el grupo si encontró algo", async () => {
    services.users.getUsersPageService.mockImplementation(async (params: { page: number; query?: string }) =>
      params.query ? pageOf([carla], 1) : pageOf(unassignedUsers, 25)
    );
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    await ui.click(unassignedToggle());
    await ui.click(await screen.findByRole("button", { name: "Siguiente" }));
    await screen.findByText("Página 2 de 3");

    await ui.type(searchBox(), "carla");

    await waitFor(() => expect(lastUnassignedCall()).toEqual({ page: 0, size: 10, query: "carla", unassigned: true }));
    expect(await screen.findByText("carla@example.com")).toBeInTheDocument();
    expect(within(unassignedToggle().closest("tr") as HTMLElement).getByText("1 cuenta")).toBeInTheDocument();
  });

  it("espera a que se termine de escribir: una sola búsqueda al servidor, no una por letra", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    await waitFor(() => expect(unassignedCalls().length).toBeGreaterThan(0));
    services.users.getUsersPageService.mockClear();

    await ui.type(searchBox(), "garcia");

    await waitFor(() => expect(lastUnassignedCall()).toEqual({ page: 0, size: 10, query: "garcia", unassigned: true }));
    expect(unassignedCalls().map((params) => params.query)).toEqual(["garcia"]);
  });

  it("si la búsqueda no encuentra nada en esta lista, el grupo queda cerrado con 0 cuentas", async () => {
    services.users.getUsersPageService.mockImplementation(async (params: { query?: string }) =>
      params.query ? pageOf([], 0) : pageOf()
    );
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await ui.type(searchBox(), "ana");

    await waitFor(() => expect(groupToggle("La Parrilla")).toHaveAttribute("aria-expanded", "true"));
    await waitFor(() => expect(within(unassignedToggle().closest("tr") as HTMLElement).getByText("0 cuentas")).toBeInTheDocument());
    expect(unassignedToggle()).toHaveAttribute("aria-expanded", "false");
  });

  it("abierto y vacío dice por qué", async () => {
    services.users.getUsersPageService.mockResolvedValue(pageOf([], 0));
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await ui.click(unassignedToggle());

    expect(await screen.findByText("Todas las cuentas pertenecen a un establecimiento.")).toBeInTheDocument();
  });
});

describe("UsersPage: cada lista falla por su cuenta", () => {
  it("si fallan los establecimientos muestra el error con Reintentar y deja 'Sin establecimiento' en pantalla", async () => {
    services.establishments.getEstablishmentsOverviewWithMembersService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los establecimientos y sus usuarios.")).toBeInTheDocument();
    expect(await within(unassignedToggle().closest("tr") as HTMLElement).findByText("3 cuentas")).toBeInTheDocument();
    await ui.click(unassignedToggle());
    expect(await screen.findByText("carla@example.com")).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("La Parrilla")).toBeInTheDocument();
    expect(screen.queryByText("No se pudieron cargar los establecimientos y sus usuarios.")).not.toBeInTheDocument();
  });

  it("si falla 'Sin establecimiento' lo marca en su fila y deja los establecimientos en pantalla", async () => {
    services.users.getUsersPageService.mockRejectedValue(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("La Parrilla")).toBeInTheDocument();
    // También cerrado se ve que falló
    expect(await within(unassignedToggle().closest("tr") as HTMLElement).findByText("No se pudo cargar")).toBeInTheDocument();
    await ui.click(groupToggle("La Parrilla"));
    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();

    await ui.click(unassignedToggle());
    expect(await screen.findByText("No se pudieron cargar los usuarios sin establecimiento.")).toBeInTheDocument();

    services.users.getUsersPageService.mockResolvedValue(pageOf());
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("carla@example.com")).toBeInTheDocument();
    // Los establecimientos nunca se vaciaron
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
  });

  it("sin establecimientos creados lo dice, y las cuentas sin establecimiento siguen ahí", async () => {
    services.establishments.getEstablishmentsOverviewWithMembersService.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("Todavía no hay establecimientos creados.")).toBeInTheDocument();
    expect(unassignedToggle()).toBeInTheDocument();
  });

  it("mientras carga muestra la tabla ocupada (esqueletos) y no filas", async () => {
    services.establishments.getEstablishmentsOverviewWithMembersService.mockReturnValue(new Promise(() => {}));
    renderPage();

    const table = await screen.findByRole("table", { name: "Usuarios agrupados por establecimiento" });
    expect(table).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("button", { name: /^Usuarios de / })).not.toBeInTheDocument();
    expect(unassignedToggle()).toBeInTheDocument();
  });
});

describe("UsersPage: cambiar de vista", () => {
  it("'Lista' muestra la tabla plana de siempre, y volver a 'Por establecimiento' muestra los grupos", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await ui.click(screen.getByRole("button", { name: "Lista" }));

    expect(screen.getByRole("button", { name: "Lista" })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByText("fiona@example.com")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Establecimiento" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Usuarios de La Parrilla" })).not.toBeInTheDocument();
    expect(services.users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 10, query: "" });

    await ui.click(screen.getByRole("button", { name: "Por establecimiento" }));

    expect(await screen.findByRole("button", { name: "Usuarios de La Parrilla" })).toBeInTheDocument();
    expect(screen.queryByText("fiona@example.com")).not.toBeInTheDocument();
  });

  it("el texto de búsqueda y el filtro por rol pasan de una vista a la otra", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");
    await ui.type(searchBox(), "fiona");
    await ui.click(screen.getByRole("combobox", { name: "Filtrar por rol" }));
    await ui.click(await screen.findByRole("option", { name: "ROLE_ADMIN" }));

    await ui.click(screen.getByRole("button", { name: "Lista" }));

    expect(searchBox()).toHaveValue("fiona");
    expect(screen.getByRole("combobox", { name: "Filtrar por rol" })).toHaveTextContent("ROLE_ADMIN");
    await waitFor(() => expect(services.users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 10, query: "fiona" }));
  });

  it("en la lista no pide el overview con miembros más de una vez ni las cuentas sin establecimiento de nuevo", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla");

    await ui.click(screen.getByRole("button", { name: "Lista" }));
    await screen.findByText("fiona@example.com");

    expect(services.establishments.getEstablishmentsOverviewWithMembersService).toHaveBeenCalledTimes(1);
    expect(unassignedCalls()).toHaveLength(1);
  });

  it("'Nuevo usuario' sigue arriba en las dos vistas", async () => {
    const ui = renderPage();
    expect(screen.getByRole("button", { name: "Nuevo usuario" })).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Lista" }));

    expect(screen.getByRole("button", { name: "Nuevo usuario" })).toBeInTheDocument();
  });
});
