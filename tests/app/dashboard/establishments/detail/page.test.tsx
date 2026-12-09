import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// With the Radix dialogs in jsdom, cold or on a loaded machine, 1 s is too short.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getEstablishmentsService: vi.fn(),
  getEstablishmentService: vi.fn(),
  getEstablishmentsOverviewService: vi.fn(),
  getEstablishmentsOverviewWithMembersService: vi.fn(),
  getEstablishmentPlatformDetailService: vi.fn(),
  createEstablishmentService: vi.fn(),
  updateEstablishmentService: vi.fn(),
  deleteEstablishmentService: vi.fn(),
}));
vi.mock("@/modules/admin/services/establishmentService", () => service);

// The owner picker of the establishment dialog searches users
const users = vi.hoisted(() => ({ getUsersPageService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...users,
}));

// The "Suscripción" tab asks the billing of the restaurant: without this mock it would be a real GET to the API.
const billing = vi.hoisted(() => ({
  getEstablishmentBillingService: vi.fn(),
  getPaymentsPageService: vi.fn(),
  getGrantsPageService: vi.fn(),
  getReceiptService: vi.fn(),
  registerPaymentService: vi.fn(),
  uploadReceiptService: vi.fn(),
  voidPaymentService: vi.fn(),
  createGrantsService: vi.fn(),
  revokeGrantService: vi.fn(),
  getPaymentClaimsPageService: vi.fn(),
  BILLING_PAGE_SIZE: 20,
  RECEIPT_UPLOAD_TIMEOUT_MS: 60_000,
}));
vi.mock("@/modules/billing/services/billingService", () => billing);

// "Quitar plan asignado" of the owner's card: without this mock it would be a real PUT to the API.
const subscriptionService = vi.hoisted(() => ({ removeAssignedPlanService: vi.fn(), getUsersSubscriptionsService: vi.fn() }));
vi.mock("@/modules/admin/services/subscriptionService", () => subscriptionService);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// The page reads the id from the route and keeps the selected tab in the query string.
const navigation = vi.hoisted(() => ({
  id: "12" as string | string[] | undefined,
  search: "",
  pathname: "/dashboard/establishments/12",
  push: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: navigation.id }),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
  useRouter: () => ({ push: navigation.push, replace: navigation.replace }),
}));

import EstablishmentDetailPage from "@/app/(dashboard)/dashboard/establishments/[id]/page";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import { useAuthStore } from "@/modules/auth/store/auth";
import { formatDate } from "@/modules/admin/utils/establishmentDetail";
import type { EstablishmentPlatformDetail } from "@/modules/admin/types/establishment";
import {
  makeDetailActivity,
  makeDetailEstablishment,
  makeDetailOwner,
  makeDetailPayments,
  makeDetailPlan,
  makeDetailSettings,
  makeMember,
  makeOwnerMember,
  makePlatformDetail,
} from "../../../../helpers/establishments";
import { makeBilling, makePage } from "../../../../helpers/billing";
import { makeAxiosError, makeCodedAxiosError } from "../../../../helpers/rbac";
import { daysFromNow } from "../../../../helpers/subscriptions";
import { makeAdminUser } from "../../../../helpers/users";

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EstablishmentDetailPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const detailCalls = () => service.getEstablishmentPlatformDetailService.mock.calls.length;
const load = (detail: EstablishmentPlatformDetail) => service.getEstablishmentPlatformDetailService.mockResolvedValue(detail);

/** The page once its data is in. */
const renderLoaded = async (detail: EstablishmentPlatformDetail = makePlatformDetail()) => {
  load(detail);
  const ui = renderPage();
  await screen.findByRole("heading", { level: 1, name: detail.establishment.name });
  return ui;
};

const card = (name: string) => screen.getByRole("group", { name });
const tab = (name: string) => screen.getByRole("tab", { name });

beforeEach(() => {
  vi.clearAllMocks();
  navigation.id = "12";
  navigation.search = "";
  navigation.pathname = "/dashboard/establishments/12";
  useEstablishmentsStore.setState({ establishments: [] });
  useAuthStore.setState({ user: null });
  users.getUsersPageService.mockResolvedValue({ data: [], total: 0 });
  service.getEstablishmentPlatformDetailService.mockResolvedValue(makePlatformDetail());
  service.getEstablishmentsOverviewService.mockResolvedValue([]);
  service.getEstablishmentsOverviewWithMembersService.mockResolvedValue([]);
  service.deleteEstablishmentService.mockResolvedValue(undefined);
  service.updateEstablishmentService.mockResolvedValue(makeDetailEstablishment());
  billing.getEstablishmentBillingService.mockResolvedValue(makeBilling());
  billing.getPaymentClaimsPageService.mockResolvedValue(makePage([]));
  subscriptionService.removeAssignedPlanService.mockResolvedValue({});
});

describe("EstablishmentDetailPage: carga", () => {
  it("mientras llega muestra un esqueleto anunciado como carga, y no pide nada más", () => {
    service.getEstablishmentPlatformDetailService.mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Cargando el establecimiento…")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(detailCalls()).toBe(1);
    expect(service.getEstablishmentPlatformDetailService).toHaveBeenCalledWith(12);
  });

  it("con todos los datos dibuja el encabezado, el volver a la lista, las acciones y las cuatro pestañas", async () => {
    await renderLoaded();

    expect(screen.getByRole("heading", { level: 1, name: "La Parrilla de Juan" })).toBeInTheDocument();
    expect(screen.getByText("La Plata · Dueño: Juan Pérez")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Establecimientos" })).toHaveAttribute("href", "/dashboard/establishments");
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar" })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Secciones del establecimiento" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((item) => item.textContent)).toEqual(["Resumen", "Equipo", "Suscripción", "Configuración y pagos"]);
    expect(tab("Resumen")).toHaveAttribute("aria-selected", "true");
  });

  it("el dueño sin nombre se muestra por su email", async () => {
    await renderLoaded(makePlatformDetail({ owner: makeDetailOwner({ firstName: null, lastName: null, email: "dueno@x.com" }) }));

    expect(screen.getByText("La Plata · Dueño: dueno@x.com")).toBeInTheDocument();
  });
});

describe("EstablishmentDetailPage: cifras", () => {
  it("muestra las cinco cantidades, y los pedidos y las ventas de 24 horas con la moneda", async () => {
    await renderLoaded();

    // every figure card has its label as a button (it carries the definition in a tooltip); the value sits in the same card
    const figure = (label: string) => screen.getByRole("button", { name: label }).parentElement?.parentElement?.textContent;
    expect(figure("Usuarios")).toContain("4");
    expect(figure("Mesas")).toContain("12");
    expect(figure("Productos")).toContain("38");
    expect(figure("Menús")).toContain("3");
    expect(figure("Categorías")).toContain("6");
    expect(figure("Pedidos (24 h)")).toContain("18");
    expect(figure("Ventas (24 h)")).toContain("$ 245.300,50");
  });

  it("cada cantidad explica qué cuenta (el mismo texto de los encabezados de la tabla)", async () => {
    const ui = await renderLoaded();

    expect(screen.getByRole("button", { name: "Usuarios" })).toHaveAccessibleDescription(
      "Empleados activos con cuenta de usuario. No se cuenta al propietario."
    );
    await ui.hover(screen.getByRole("button", { name: "Mesas" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Mesas del salón, de todos los pisos.");
  });

  it("sin la actividad no hay tarjetas de pedidos ni de ventas, pero las cantidades siguen", async () => {
    await renderLoaded(makePlatformDetail({ activity: null, warnings: ["activity: unavailable"] }));

    expect(screen.queryByRole("button", { name: "Pedidos (24 h)" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ventas (24 h)" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mesas" })).toBeInTheDocument();
  });
});

describe("EstablishmentDetailPage: Resumen", () => {
  it("«Datos y contacto» muestra los datos con el teléfono y el email como enlaces", async () => {
    await renderLoaded();
    const contact = within(card("Datos y contacto"));

    expect(contact.getByText("La Parrilla de Juan")).toBeInTheDocument();
    expect(contact.getByText("Argentina")).toBeInTheDocument();
    expect(contact.getByText("Buenos Aires")).toBeInTheDocument();
    expect(contact.getByText("La Plata")).toBeInTheDocument();
    expect(contact.getByText("Calle 7 1234")).toBeInTheDocument();
    expect(contact.getByRole("link", { name: "+54 221 456-7890" })).toHaveAttribute("href", "tel:+542214567890");
    expect(contact.getByRole("link", { name: "contacto@laparrilla.com" })).toHaveAttribute("href", "mailto:contacto@laparrilla.com");
    expect(contact.getByText("10 de marzo de 2026")).toBeInTheDocument();
    expect(contact.getByText("12")).toBeInTheDocument();
  });

  it("el sitio web https es un enlace que se abre aparte y sin pasar el origen", async () => {
    await renderLoaded();

    const link = within(card("Datos y contacto")).getByRole("link", { name: "https://laparrilla.example.com" });
    expect(link).toHaveAttribute("href", "https://laparrilla.example.com/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it.each(["javascript:alert(1)", "www.laparrilla.com", "data:text/html,hola", "ftp://x.com"])(
    "un sitio web que no es http(s) (%s) se muestra como texto, no como enlace",
    async (website) => {
      await renderLoaded(makePlatformDetail({ establishment: makeDetailEstablishment({ website }) }));
      const contact = within(card("Datos y contacto"));

      expect(contact.getByText(website)).toBeInTheDocument();
      expect(contact.queryByRole("link", { name: website })).not.toBeInTheDocument();
    }
  );

  it("sin sitio web, teléfono ni descripción muestra una raya y no un enlace vacío", async () => {
    await renderLoaded(
      makePlatformDetail({ establishment: makeDetailEstablishment({ website: null, phone: "", description: null }) })
    );

    expect(within(card("Datos y contacto")).queryByRole("link", { name: /^tel:/ })).not.toBeInTheDocument();
    expect(within(card("Perfil del local")).getByText("Descripción").nextElementSibling).toHaveTextContent("—");
  });

  it("«Perfil del local» muestra la descripción y los horarios respetando los saltos de línea", async () => {
    await renderLoaded();
    const profile = within(card("Perfil del local"));

    expect(profile.getByText(/Parrilla de campo\./).closest("dd")).toHaveClass("whitespace-pre-line");
    expect(profile.getByText(/Lun a Vie 12:00-23:00/).closest("dd")).toHaveClass("whitespace-pre-line");
    expect(profile.getByText(/Lun a Vie 12:00-23:00/)).toHaveTextContent("Sáb 12:00-01:00");
    expect(profile.getByText("Parrilla argentina")).toBeInTheDocument();
    expect(profile.getByText("80 personas")).toBeInTheDocument();
    expect(profile.getByText("5 km")).toBeInTheDocument();
    expect(profile.getByText("Pago al final: cuenta abierta")).toBeInTheDocument();
  });

  it("los servicios dicen «Sí» o «No» con todas las letras", async () => {
    await renderLoaded();
    const amenities = within(screen.getByRole("list", { name: "Servicios del local" }));

    expect(amenities.getByText("WiFi: Sí")).toBeInTheDocument();
    expect(amenities.getByText("Estacionamiento: No")).toBeInTheDocument();
    expect(amenities.getByText("Acepta tarjetas: Sí")).toBeInTheDocument();
    expect(amenities.getByText("Acepta reservas: Sí")).toBeInTheDocument();
  });

  it("las zonas del salón son chips y se cuentan", async () => {
    await renderLoaded();

    expect(screen.getByRole("heading", { name: /Zonas del salón/ })).toHaveTextContent("(2)");
    const zones = within(screen.getByRole("list", { name: "Zonas del salón" }));
    expect(zones.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Salón principal", "Terraza"]);
  });

  it("sin planos lo dice", async () => {
    await renderLoaded(makePlatformDetail({ establishment: makeDetailEstablishment({ floorPlans: [] }) }));

    expect(screen.getByText("Todavía no cargó planos del salón.")).toBeInTheDocument();
  });

  it("solo dibuja las imágenes que son URL http(s) seguras, con su texto alternativo", async () => {
    await renderLoaded(
      makePlatformDetail({
        establishment: makeDetailEstablishment({
          profileImageUrl: "https://cdn.example.com/perfil.png",
          menuBannerUrl: "javascript:alert(1)",
        }),
      })
    );

    const profile = screen.getByAltText("Imagen de perfil de La Parrilla de Juan");
    expect(profile).toHaveAttribute("src", "https://cdn.example.com/perfil.png");
    expect(profile).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(screen.queryByAltText("Banner del menú de La Parrilla de Juan")).not.toBeInTheDocument();
  });

  it("si una imagen no carga desaparece, sin dejar un cuadro roto", async () => {
    await renderLoaded(
      makePlatformDetail({ establishment: makeDetailEstablishment({ menuBannerUrl: "https://cdn.example.com/roto.png" }) })
    );

    fireEvent.error(screen.getByAltText("Banner del menú de La Parrilla de Juan"));

    expect(screen.queryByAltText("Banner del menú de La Parrilla de Juan")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("sin imágenes no hay etiquetas img", async () => {
    await renderLoaded();

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("«Dueño y plan» muestra al dueño con sus datos y su rol", async () => {
    await renderLoaded();
    const owner = within(card("Dueño y plan"));

    expect(owner.getByText("Juan Pérez")).toBeInTheDocument();
    expect(owner.getByRole("link", { name: "juan@laparrilla.com" })).toHaveAttribute("href", "mailto:juan@laparrilla.com");
    expect(owner.getByRole("link", { name: "+54 9 221 555-0001" })).toBeInTheDocument();
    expect(within(owner.getByRole("list", { name: "Roles del dueño" })).getByText("Administrador")).toBeInTheDocument();
  });

  it("muestra el plan, su estado y quién lo cobra", async () => {
    await renderLoaded();
    const plan = within(card("Dueño y plan"));

    expect(plan.getByText("Profesional")).toBeInTheDocument();
    expect(plan.getByText("Activo")).toBeInTheDocument();
    expect(plan.getByText("Mercado Pago")).toBeInTheDocument();
    expect(plan.queryByText(/rigen los límites/)).not.toBeInTheDocument();
  });

  it("el uso frente a los límites son barras de progreso accesibles con «usado / límite»", async () => {
    await renderLoaded();
    const usage = within(screen.getByRole("list", { name: "Uso del plan" }));

    const bar = usage.getByRole("progressbar", { name: "Productos" });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuenow", "12");
    expect(bar).toHaveAttribute("aria-valuetext", "12 de 100 (12 %)");
    expect(usage.getByText("12 / 100")).toBeInTheDocument();
    expect(usage.getByText("40 / 50")).toBeInTheDocument();
    expect(usage.getAllByRole("progressbar")).toHaveLength(5);
  });

  it("un límite -1 dice «Ilimitado» y no tiene barra", async () => {
    await renderLoaded();
    const usage = within(screen.getByRole("list", { name: "Uso del plan" }));

    expect(usage.getByText("6 · Ilimitado")).toBeInTheDocument();
    expect(usage.queryByRole("progressbar", { name: "Categorías" })).not.toBeInTheDocument();
  });

  it("avisa que el uso y los límites son de este establecimiento, no la suma de los del dueño", async () => {
    await renderLoaded();

    expect(screen.getByText("Uso de este establecimiento: los límites se aplican a cada uno por separado.")).toBeInTheDocument();
    expect(screen.queryByText(/suma todos sus establecimientos/)).not.toBeInTheDocument();
    const plan = within(card("Dueño y plan"));
    expect(plan.getByText("Plan del dueño")).toBeInTheDocument();
    expect(plan.getByText("Delivery en este establecimiento")).toBeInTheDocument();
  });

  it("desde el 80 % avisa «Cerca del límite» y desde el 100 % «Límite alcanzado» o «superado»", async () => {
    await renderLoaded(
      makePlatformDetail({
        plan: makeDetailPlan({
          usage: { menuItems: 80, tables: 50, employees: 31, categories: 1, optionGroups: 1, promotions: 1 },
          limits: { menuItems: 100, tables: 50, employees: 30, categories: 10, optionGroups: 20, promotions: 10 },
        }),
      })
    );
    const usage = screen.getByRole("list", { name: "Uso del plan" });

    expect(within(usage).getByText("· Cerca del límite")).toBeInTheDocument();
    expect(within(usage).getByText("· Límite alcanzado")).toBeInTheDocument();
    expect(within(usage).getByText("· Límite superado")).toBeInTheDocument();
    expect(within(usage).getByRole("progressbar", { name: "Productos" }).firstElementChild).toHaveClass("bg-amber-500");
    expect(within(usage).getByRole("progressbar", { name: "Mesas" }).firstElementChild).toHaveClass("bg-red-500");
    expect(within(usage).getByRole("progressbar", { name: "Categorías" }).firstElementChild).toHaveClass("bg-brand");
    // an overuse is a full bar, and the reader still gets the real figures
    const over = within(usage).getByRole("progressbar", { name: "Empleados" });
    expect(over.firstElementChild).toHaveStyle({ width: "100%" });
    expect(over).toHaveAttribute("aria-valuenow", "30");
    expect(over).toHaveAttribute("aria-valuetext", "31 de 30 (100 %)");
  });

  it("si nada cubre a este establecimiento (bloqueado, o en el plan Free según el servidor) avisa que rigen los límites de Free y que se mire la suscripción antes de cobrar", async () => {
    await renderLoaded(
      makePlatformDetail({
        plan: makeDetailPlan({ planType: "PRO", status: "PAST_DUE", effectivePlanType: "FREE", paymentProvider: null }),
      })
    );
    const plan = within(card("Dueño y plan"));

    expect(
      plan.getByText(
        "Nada cubre a este establecimiento: está bloqueado o, si el servidor tiene activado el plan Free, funciona con ese plan. En los dos casos rigen los límites del plan Free. Revisa su pestaña Suscripción antes de registrar un pago para desbloquearlo."
      )
    ).toBeInTheDocument();
    // It no longer claims the restaurant is locked outright.
    expect(plan.queryByText(/Nada cubre a este establecimiento \(está bloqueado\)/)).not.toBeInTheDocument();
    expect(plan.getByText("Pago vencido")).toBeInTheDocument();
    expect(plan.getByText("Sin cobro")).toBeInTheDocument();
  });

  it("si el dueño tiene un plan cobrado por un proveedor y este establecimiento otro, lo dice sin alarma (es informativo, no una advertencia)", async () => {
    await renderLoaded(makePlatformDetail({ plan: makeDetailPlan({ planType: "PRO", effectivePlanType: "ENTERPRISE" }) }));
    const plan = within(card("Dueño y plan"));

    const notice = plan.getByText("Este establecimiento tiene el plan Enterprise, distinto del plan del dueño: rigen los límites de ese plan.");
    expect(notice.closest("[role=note]")).toHaveClass("bg-zinc-50");
    expect(notice.closest("[role=note]")).not.toHaveClass("bg-amber-50");
    expect(plan.getByText("Plan del dueño")).toBeInTheDocument();
  });

  it("un plan que cobra un proveedor se llama «Plan del dueño» y no ofrece quitarlo (el backend manda null y respondería 409)", async () => {
    await renderLoaded();
    const plan = within(card("Dueño y plan"));

    expect(plan.getByText("Plan del dueño")).toBeInTheDocument();
    expect(plan.getByText("Mercado Pago")).toBeInTheDocument();
    expect(plan.queryByText("Plan asignado al dueño")).not.toBeInTheDocument();
    expect(plan.queryByRole("button", { name: "Quitar plan asignado" })).not.toBeInTheDocument();
    expect(plan.queryByText(/antes de que los planes fueran por establecimiento/)).not.toBeInTheDocument();
  });

  describe("el plan que se le asignó al dueño a mano (assignedPlanCoveredUntil)", () => {
    const assignedPlan = (overrides: Partial<ReturnType<typeof makeDetailPlan>> = {}) =>
      makeDetailPlan({ planType: "PRO", displayName: "Profesional", status: "ACTIVE", paymentProvider: null, ...overrides });

    it("vigente: se dice como tal, cubre a todos los establecimientos hasta la fecha del backend, y se puede quitar desde la tarjeta", async () => {
      const coveredUntil = daysFromNow(12);
      const ui = await renderLoaded(makePlatformDetail({ plan: assignedPlan({ assignedPlanCoveredUntil: coveredUntil }) }));
      const plan = within(card("Dueño y plan"));

      expect(plan.getByText("Plan asignado al dueño")).toBeInTheDocument();
      expect(plan.queryByText("Plan del dueño")).not.toBeInTheDocument();
      expect(plan.getByText("Sin cobro")).toBeInTheDocument();
      expect(
        plan.getByText(
          `Es un plan que se le asignó al dueño antes de que los planes fueran por establecimiento: cubre a todos sus establecimientos hasta el ${formatDate(coveredUntil)}. Ya no se asignan planes al dueño: para darle uno a un solo establecimiento, usa Bonificaciones o la pestaña Suscripción.`
        )
      ).toBeInTheDocument();
      // The date already holds the month and the grace: the card does not work them out again
      expect(plan.queryByText(/5 días de gracia/)).not.toBeInTheDocument();

      await ui.click(plan.getByRole("button", { name: "Quitar plan asignado" }));
      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent(`Se quita el plan Profesional que se le asignó a Juan Pérez. Ese plan cubre a todos sus establecimientos hasta el ${formatDate(coveredUntil)}.`);
      const detailCallsBefore = detailCalls();
      await ui.click(within(dialog).getByRole("button", { name: "Quitar plan" }));

      await waitFor(() => expect(subscriptionService.removeAssignedPlanService).toHaveBeenCalledWith("owner-juan"));
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Se quitó el plan asignado a Juan Pérez"));
      // The detail is read again: it no longer shows the plan that was taken back
      await waitFor(() => expect(detailCalls()).toBeGreaterThan(detailCallsBefore));
    });

    it("CANCELED pero todavía vigente (hasta fin de mes): se dice igual, con su fecha y la acción", async () => {
      const coveredUntil = daysFromNow(5);
      await renderLoaded(makePlatformDetail({ plan: assignedPlan({ status: "CANCELED", assignedPlanCoveredUntil: coveredUntil }) }));
      const plan = within(card("Dueño y plan"));

      expect(plan.getByText("Plan asignado al dueño")).toBeInTheDocument();
      expect(plan.getByText("Cancelado")).toBeInTheDocument();
      expect(plan.getByText(new RegExp(`cubre a todos sus establecimientos hasta el ${formatDate(coveredUntil)}`))).toBeInTheDocument();
      expect(plan.getByRole("button", { name: "Quitar plan asignado" })).toBeInTheDocument();
    });

    it.each([
      ["ACTIVE (la suscripción sigue diciéndolo)", "ACTIVE"],
      ["CANCELED", "CANCELED"],
    ] as const)("vencido y %s: no dice que cubre, no ofrece quitarlo y se trata como un dueño sin plan", async (_label, status) => {
      await renderLoaded(
        makePlatformDetail({
          plan: assignedPlan({ status, assignedPlanCoveredUntil: daysFromNow(-3), effectivePlanType: "FREE" }),
        })
      );
      const plan = within(card("Dueño y plan"));

      expect(plan.getByText("Plan de este establecimiento")).toBeInTheDocument();
      expect(plan.queryByText("Plan asignado al dueño")).not.toBeInTheDocument();
      expect(plan.queryByText("Plan del dueño")).not.toBeInTheDocument();
      expect(plan.queryByText("Profesional")).not.toBeInTheDocument();
      expect(plan.queryByText("Sin cobro")).not.toBeInTheDocument();
      expect(plan.queryByText(/cubre a todos sus establecimientos/)).not.toBeInTheDocument();
      expect(plan.queryByRole("button", { name: "Quitar plan asignado" })).not.toBeInTheDocument();
      // Nothing points at an owner row that is not there
      expect(plan.queryByText(/distinto del plan del dueño/)).not.toBeInTheDocument();
      expect(plan.queryByText(/Nada cubre a este establecimiento/)).not.toBeInTheDocument();
    });

    it("de un backend que no manda la fecha: no afirma que cubra ni ofrece quitarlo, y deja las filas del dueño como estaban", async () => {
      await renderLoaded(makePlatformDetail({ plan: assignedPlan({ assignedPlanCoveredUntil: undefined }) }));
      const plan = within(card("Dueño y plan"));

      expect(plan.getByText("Plan del dueño")).toBeInTheDocument();
      expect(plan.getByText("Profesional")).toBeInTheDocument();
      expect(plan.queryByText("Plan asignado al dueño")).not.toBeInTheDocument();
      expect(plan.queryByText(/cubre a todos sus establecimientos/)).not.toBeInTheDocument();
      expect(plan.queryByRole("button", { name: "Quitar plan asignado" })).not.toBeInTheDocument();
    });
  });

  it("un dueño sin plan propio (Free) no muestra «Plan del dueño», estado ni cobro: dice el plan de este establecimiento y por qué lo tiene, sin advertencia", async () => {
    await renderLoaded(
      makePlatformDetail({
        plan: makeDetailPlan({ planType: "FREE", displayName: "Free", status: "ACTIVE", paymentProvider: null, effectivePlanType: "LIGHT" }),
      })
    );
    const plan = within(card("Dueño y plan"));

    expect(plan.getByText("Plan de este establecimiento")).toBeInTheDocument();
    expect(plan.getByText("Light")).toBeInTheDocument();
    expect(plan.queryByText("Plan del dueño")).not.toBeInTheDocument();
    expect(plan.queryByText("Plan asignado al dueño")).not.toBeInTheDocument();
    expect(plan.queryByText("Estado")).not.toBeInTheDocument();
    expect(plan.queryByText("Cobra")).not.toBeInTheDocument();
    expect(plan.queryByRole("button", { name: "Quitar plan asignado" })).not.toBeInTheDocument();
    expect(plan.getByText("Delivery en este establecimiento")).toBeInTheDocument();
    // The usual case now (a tier of its own under an owner with no plan) is not a warning, and it does not point at an owner row
    expect(plan.queryByText(/distinto del plan del dueño/)).not.toBeInTheDocument();
    const note = plan.getByText("Este establecimiento tiene el plan Light por un pago o una bonificación propios, no por el dueño: rigen los límites de ese plan.");
    expect(note.closest("[role=note]")).toHaveClass("bg-zinc-50");
    expect(card("Dueño y plan").querySelector(".bg-amber-50")).toBeNull();
  });

  it("un dueño Free en un establecimiento que Free también cubre no muestra ningún aviso", async () => {
    await renderLoaded(
      makePlatformDetail({ plan: makeDetailPlan({ planType: "FREE", displayName: "Free", status: "ACTIVE", paymentProvider: null, effectivePlanType: "FREE" }) })
    );
    const plan = within(card("Dueño y plan"));

    expect(plan.queryByRole("note")).not.toBeInTheDocument();
    expect(plan.queryByText(/Nada cubre a este establecimiento/)).not.toBeInTheDocument();
  });

  it("«Actividad» muestra el último pedido (relativo y con fecha), las ventanas móviles y los importes con la moneda", async () => {
    await renderLoaded(
      makePlatformDetail({ activity: makeDetailActivity({ lastOrderAt: new Date(Date.now() - 2 * 3600_000).toISOString() }) })
    );
    const activity = within(card("Actividad"));

    expect(activity.getByText("hace 2 h")).toBeInTheDocument();
    expect(activity.getByText("Pedidos, últimas 24 h").nextElementSibling).toHaveTextContent("18");
    expect(activity.getByText("Pedidos, últimos 30 días").nextElementSibling).toHaveTextContent("540");
    expect(activity.getByText("Ventas, últimas 24 h").nextElementSibling).toHaveTextContent("$ 245.300,50");
    expect(activity.getByText("Ventas, últimos 30 días").nextElementSibling).toHaveTextContent("$ 6.120.450,00");
    expect(activity.getByText(/ventanas móviles/)).toBeInTheDocument();
  });

  it("un local sin pedidos lo dice", async () => {
    await renderLoaded(makePlatformDetail({ activity: makeDetailActivity({ lastOrderAt: null, orders24h: 0, orders30d: 0 }) }));

    expect(within(card("Actividad")).getByText("Todavía no tuvo pedidos")).toBeInTheDocument();
  });

  it("sin moneda (la configuración no cargó) los importes van sin símbolo y lo aclara", async () => {
    await renderLoaded(
      makePlatformDetail({
        settings: null,
        warnings: ["settings: unavailable"],
        activity: makeDetailActivity({ currency: null, sales24h: 1234.5 }),
      })
    );

    const activity = within(card("Actividad"));
    expect(activity.getByText("Ventas, últimas 24 h").nextElementSibling).toHaveTextContent("1.234,5");
    expect(activity.getByText("Ventas, últimas 24 h").nextElementSibling).not.toHaveTextContent("$");
    expect(activity.getByText(/La moneda no está disponible/)).toBeInTheDocument();
  });
});

describe("EstablishmentDetailPage: Equipo", () => {
  it("la tabla es una tabla real con el dueño primero y su insignia", async () => {
    const ui = await renderLoaded();
    await ui.click(tab("Equipo"));

    const table = screen.getByRole("table", { name: "Equipo del establecimiento" });
    expect(within(table).getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Miembro", "Rol", "Teléfono", "Estado"]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("Juan Pérez", { exact: false })).toBeInTheDocument();
    expect(within(rows[0]).getByText("Dueño")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Ana García")).toBeInTheDocument();
    expect(within(rows[1]).queryByText("Dueño")).not.toBeInTheDocument();
  });

  it("cada miembro muestra su rol, su teléfono, su email y el estado de su cuenta", async () => {
    const ui = await renderLoaded(
      makePlatformDetail({
        members: [
          makeOwnerMember(),
          makeMember({ id: "m-ana", phoneNumber: "+54 9 221 555-0002" }),
          makeMember({ id: "m-leo", firstName: "Leo", lastName: "Paz", email: "leo@example.com", accountLocked: true, phoneNumber: null }),
        ],
      })
    );
    await ui.click(tab("Equipo"));
    const table = within(screen.getByRole("table", { name: "Equipo del establecimiento" }));

    expect(table.getByText("ana@example.com")).toBeInTheDocument();
    expect(table.getByRole("link", { name: "+54 9 221 555-0002" })).toHaveAttribute("href", "tel:+5492215550002");
    expect(table.getAllByText("Verificado").length).toBeGreaterThan(0);
    expect(table.getByText("Bloqueado")).toBeInTheDocument();
    expect(table.getByRole("button", { name: "Cambiar rol de Ana García" })).toBeInTheDocument();
  });

  it("el rol de una persona del personal abre el diálogo de cambio de rol", async () => {
    const ui = await renderLoaded();
    await ui.click(tab("Equipo"));

    await ui.click(screen.getByRole("button", { name: "Cambiar rol de Ana García" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Cambiar rol" })).toBeInTheDocument();
    expect(within(dialog).getByText("Ana García")).toBeInTheDocument();
  });

  it("el rol del dueño también se cambia desde aquí", async () => {
    const ui = await renderLoaded();
    await ui.click(tab("Equipo"));

    await ui.click(screen.getByRole("button", { name: "Cambiar rol de Juan Pérez" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("enlaza a Usuarios para gestionar las cuentas", async () => {
    const ui = await renderLoaded();
    await ui.click(tab("Equipo"));

    expect(screen.getByRole("link", { name: "Gestionar en Usuarios" })).toHaveAttribute("href", "/dashboard/users");
  });

  it("aclara que la cifra «Usuarios» no cuenta al dueño", async () => {
    const ui = await renderLoaded();
    await ui.click(tab("Equipo"));

    expect(screen.getByText(/no al dueño/)).toBeInTheDocument();
  });

  it("si solo existe el dueño dice que el local todavía no tiene personal con cuenta", async () => {
    const ui = await renderLoaded(makePlatformDetail({ members: [makeOwnerMember()] }));
    await ui.click(tab("Equipo"));

    expect(screen.getByText("Este local todavía no tiene personal con cuenta.")).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Equipo del establecimiento" })).getByText("Dueño")).toBeInTheDocument();
  });

  it("con personal no muestra ese aviso", async () => {
    const ui = await renderLoaded();
    await ui.click(tab("Equipo"));

    expect(screen.queryByText("Este local todavía no tiene personal con cuenta.")).not.toBeInTheDocument();
  });
});

describe("EstablishmentDetailPage: Configuración y pagos", () => {
  const openConfig = async (detail?: EstablishmentPlatformDetail) => {
    const ui = await renderLoaded(detail);
    await ui.click(tab("Configuración y pagos"));
    return ui;
  };

  it("lista la configuración con etiquetas en español", async () => {
    await openConfig();
    const settings = within(card("Configuración"));

    const value = (label: string) => settings.getByText(label).nextElementSibling;
    expect(value("Zona horaria")).toHaveTextContent("America/Argentina/Buenos_Aires");
    expect(value("Moneda")).toHaveTextContent("ARS");
    expect(value("Idioma")).toHaveTextContent("Español");
    expect(value("Modo de ingredientes")).toHaveTextContent(/^Básico/);
    expect(value("Caja abierta requerida")).toHaveTextContent("Sí");
    expect(value("Servicio por separado")).toHaveTextContent("No");
    expect(value("Delivery habilitado")).toHaveTextContent("Sí");
    expect(value("Costo de envío")).toHaveTextContent("$ 1.500,00");
    expect(value("Delivery pausado hasta")).toHaveTextContent("No está pausado");
    expect(value("Marca")).toHaveTextContent("La Parrilla");
  });

  it("el delivery pausado muestra hasta cuándo, en la zona horaria del local", async () => {
    await openConfig(
      makePlatformDetail({ settings: makeDetailSettings({ deliveryPausedUntil: new Date(Date.now() + 5 * 3600_000).toISOString() }) })
    );

    expect(within(card("Configuración")).getByText("Delivery pausado hasta").nextElementSibling).toHaveTextContent(/^\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/);
  });

  it("una pausa que ya venció no se muestra como pausa", async () => {
    await openConfig(
      makePlatformDetail({ settings: makeDetailSettings({ deliveryPausedUntil: new Date(Date.now() - 3600_000).toISOString() }) })
    );

    expect(within(card("Configuración")).getByText("Delivery pausado hasta").nextElementSibling).toHaveTextContent("No está pausado");
  });

  it("dice si los datos de transferencia están configurados, sin mostrar nada bancario", async () => {
    await openConfig();
    expect(within(card("Configuración")).getByText("Configurados")).toBeInTheDocument();
    expect(within(card("Configuración")).getByText(/no muestra los datos bancarios/)).toBeInTheDocument();
  });

  it("sin datos de transferencia dice «Sin configurar»", async () => {
    await openConfig(makePlatformDetail({ settings: makeDetailSettings({ hasTransferData: false, brandName: null }) }));

    expect(within(card("Configuración")).getByText("Sin configurar")).toBeInTheDocument();
    expect(within(card("Configuración")).getByText("Marca").nextElementSibling).toHaveTextContent("—");
  });

  it("los avisos del local son píldoras de activado o desactivado, con texto", async () => {
    await openConfig();
    const prefs = within(screen.getByRole("list", { name: "Preferencias de avisos" }));

    expect(prefs.getByText("Nuevos pedidos: Activado")).toBeInTheDocument();
    expect(prefs.getByText("Pedidos cancelados: Activado")).toBeInTheDocument();
    expect(prefs.getByText("Reservas: Desactivado")).toBeInTheDocument();
    expect(prefs.getByText("Stock bajo: Desactivado")).toBeInTheDocument();
    expect(prefs.getByText("Reportes diarios: Activado")).toBeInTheDocument();
  });

  it("Mercado Pago y MODO muestran su estado, su modo y desde cuándo", async () => {
    await openConfig();
    const payments = within(card("Pagos online"));

    expect(payments.getByRole("heading", { name: "Mercado Pago" }).parentElement).toHaveTextContent("Conectado");
    expect(payments.getByText("Producción")).toBeInTheDocument();
    expect(payments.getByText("1 de abril de 2026")).toBeInTheDocument();
    expect(payments.getByRole("heading", { name: "MODO" }).parentElement).toHaveTextContent("No conectado");
  });

  it("una conexión que hay que rehacer dice «Reconectar» y por qué", async () => {
    await openConfig(
      makePlatformDetail({
        payments: makeDetailPayments({
          mercadoPago: { connected: true, liveMode: false, connectedAt: "2026-04-01T12:00:00.000Z", needsReconnect: true },
        }),
      })
    );
    const payments = within(card("Pagos online"));

    expect(payments.getByRole("heading", { name: "Mercado Pago" }).parentElement).toHaveTextContent("Reconectar");
    expect(payments.getByText("Pruebas")).toBeInTheDocument();
    expect(payments.getByText(/volver a conectarla/)).toBeInTheDocument();
  });
});

describe("EstablishmentDetailPage: cada bloque falla por su cuenta", () => {
  it("sin las cantidades las cifras muestran una raya y «No disponible», nunca un 0", async () => {
    await renderLoaded(makePlatformDetail({ counts: null, warnings: ["counts: unavailable"] }));

    expect(screen.getAllByText("No disponible").length).toBeGreaterThanOrEqual(5);
    expect(screen.queryByText("0")).not.toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(5);
    // the rest of the page keeps rendering
    expect(within(card("Datos y contacto")).getByText("La Parrilla de Juan")).toBeInTheDocument();
    expect(within(card("Dueño y plan")).getByText("Profesional")).toBeInTheDocument();
  });

  it("sin el plan, «Dueño y plan» muestra al dueño y «No disponible» en lugar del plan", async () => {
    await renderLoaded(makePlatformDetail({ plan: null, warnings: ["plan: unavailable"] }));
    const owner = within(card("Dueño y plan"));

    expect(owner.getByText("Juan Pérez")).toBeInTheDocument();
    expect(owner.getByText("No disponible")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Uso del plan" })).not.toBeInTheDocument();
    expect(within(card("Actividad")).getByText("Pedidos, últimas 24 h")).toBeInTheDocument();
  });

  it("sin la actividad, «Actividad» dice «No disponible» y lo demás se dibuja", async () => {
    await renderLoaded(makePlatformDetail({ activity: null, warnings: ["activity: unavailable"] }));

    const activity = within(card("Actividad"));
    expect(activity.getByText("No disponible")).toBeInTheDocument();
    expect(activity.queryByText("Pedidos, últimas 24 h")).not.toBeInTheDocument();
    // the counts of the same card come from another block
    expect(activity.getByText("Promociones").nextElementSibling).toHaveTextContent("2");
    expect(within(card("Dueño y plan")).getByText("Profesional")).toBeInTheDocument();
  });

  it("sin la configuración, esa tarjeta dice «No disponible» y los avisos y los pagos siguen", async () => {
    const ui = await renderLoaded(makePlatformDetail({ settings: null, warnings: ["settings: unavailable"] }));
    await ui.click(tab("Configuración y pagos"));

    expect(within(card("Configuración")).getByText("No disponible")).toBeInTheDocument();
    expect(within(card("Configuración")).queryByText("Zona horaria")).not.toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Preferencias de avisos" })).toBeInTheDocument();
    expect(within(card("Pagos online")).getByText("Mercado Pago")).toBeInTheDocument();
  });

  it("un settings null sin aviso también dice «No disponible» (el local puede no tenerlos)", async () => {
    const ui = await renderLoaded(makePlatformDetail({ settings: null, warnings: [] }));
    await ui.click(tab("Configuración y pagos"));

    expect(within(card("Configuración")).getByText("No disponible")).toBeInTheDocument();
    expect(screen.queryByText(/Algunos datos no se pudieron cargar/)).not.toBeInTheDocument();
  });

  it("sin los pagos, esa tarjeta dice «No disponible» y la configuración sigue", async () => {
    const ui = await renderLoaded(makePlatformDetail({ payments: null, warnings: ["payments: unavailable"] }));
    await ui.click(tab("Configuración y pagos"));

    expect(within(card("Pagos online")).getByText("No disponible")).toBeInTheDocument();
    expect(within(card("Pagos online")).queryByText("Mercado Pago")).not.toBeInTheDocument();
    expect(within(card("Configuración")).getByText("Zona horaria")).toBeInTheDocument();
  });

  it("con varios bloques caídos la página no se rompe: el equipo y los datos del local siguen", async () => {
    const ui = await renderLoaded(
      makePlatformDetail({
        counts: null,
        plan: null,
        settings: null,
        payments: null,
        activity: null,
        warnings: ["counts: unavailable", "plan: unavailable", "settings: unavailable", "payments: unavailable", "activity: unavailable"],
      })
    );

    expect(within(card("Datos y contacto")).getByText("Calle 7 1234")).toBeInTheDocument();
    await ui.click(tab("Equipo"));
    expect(screen.getByText("Ana García")).toBeInTheDocument();
  });
});

describe("EstablishmentDetailPage: avisos", () => {
  it("sin avisos no muestra el cartel", async () => {
    await renderLoaded();

    expect(screen.queryByText(/Algunos datos no se pudieron cargar/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  });

  it("un solo cartel nombra en español los bloques que no cargaron", async () => {
    await renderLoaded(makePlatformDetail({ plan: null, payments: null, warnings: ["payments: unavailable", "plan: unavailable"] }));

    expect(screen.getAllByText(/Algunos datos no se pudieron cargar/)).toHaveLength(1);
    expect(screen.getByText("Algunos datos no se pudieron cargar: Plan, Pagos.")).toBeInTheDocument();
  });

  it("«Reintentar» vuelve a pedir el detalle y, si ya llegó completo, el cartel desaparece", async () => {
    const degraded = makePlatformDetail({ plan: null, warnings: ["plan: unavailable"] });
    service.getEstablishmentPlatformDetailService.mockResolvedValueOnce(degraded).mockResolvedValue(makePlatformDetail());
    const ui = renderPage();
    await ui.click(await screen.findByRole("button", { name: "Reintentar" }));

    await waitFor(() => expect(screen.queryByText(/Algunos datos no se pudieron cargar/)).not.toBeInTheDocument());
    expect(detailCalls()).toBe(2);
    expect(within(card("Dueño y plan")).getByText("Profesional")).toBeInTheDocument();
  });

  it("mientras reintenta el botón espera, para no pedir dos veces", async () => {
    const degraded = makePlatformDetail({ plan: null, warnings: ["plan: unavailable"] });
    let release: (value: EstablishmentPlatformDetail) => void = () => {};
    service.getEstablishmentPlatformDetailService
      .mockResolvedValueOnce(degraded)
      .mockReturnValueOnce(new Promise<EstablishmentPlatformDetail>((resolve) => (release = resolve)));
    const ui = renderPage();
    await ui.click(await screen.findByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("button", { name: "Reintentando…" })).toBeDisabled();
    release(makePlatformDetail());
    await waitFor(() => expect(screen.queryByText(/Algunos datos no se pudieron cargar/)).not.toBeInTheDocument());
  });
});

describe("EstablishmentDetailPage: no existe o no se pudo cargar", () => {
  it("un 404 dice «No encontramos este establecimiento» con el camino de vuelta, sin avisos emergentes", async () => {
    service.getEstablishmentPlatformDetailService.mockRejectedValue(makeAxiosError(404, "Establishment not found"));
    renderPage();

    expect(await screen.findByText("No encontramos este establecimiento")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a Establecimientos" })).toHaveAttribute("href", "/dashboard/establishments");
    expect(screen.getByRole("link", { name: "Establecimientos" })).toBeInTheDocument();
    expect(detailCalls()).toBe(1);
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("un 400 (un id que el backend no puede leer) se trata igual", async () => {
    service.getEstablishmentPlatformDetailService.mockRejectedValue(makeAxiosError(400, "Validation failed"));
    renderPage();

    expect(await screen.findByText("No encontramos este establecimiento")).toBeInTheDocument();
  });

  it.each(["abc", "0", "-3", "1.5", "1e3"])("el id inválido %j muestra lo mismo sin pedir nada", async (id) => {
    navigation.id = id;
    renderPage();

    expect(await screen.findByText("No encontramos este establecimiento")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a Establecimientos" })).toBeInTheDocument();
    expect(service.getEstablishmentPlatformDetailService).not.toHaveBeenCalled();
  });

  it("varios segmentos en la ruta también son un id inválido", () => {
    navigation.id = ["1", "2"];
    renderPage();

    expect(screen.getByText("No encontramos este establecimiento")).toBeInTheDocument();
    expect(service.getEstablishmentPlatformDetailService).not.toHaveBeenCalled();
  });

  it("otro error muestra un mensaje con «Reintentar» y, al reintentar, la página", async () => {
    service.getEstablishmentPlatformDetailService.mockRejectedValueOnce(makeAxiosError(500, "boom")).mockResolvedValue(makePlatformDetail());
    const ui = renderPage();

    expect(await screen.findByText("No se pudo cargar el establecimiento.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Establecimientos" })).toBeInTheDocument();
    expect(screen.queryByText("No encontramos este establecimiento")).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();

    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("heading", { level: 1, name: "La Parrilla de Juan" })).toBeInTheDocument();
  });
});

describe("EstablishmentDetailPage: pestaña en la URL", () => {
  it("sin parámetro abre Resumen", async () => {
    await renderLoaded();

    expect(tab("Resumen")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("group", { name: "Datos y contacto" })).toBeInTheDocument();
  });

  it("?tab=equipo abre Equipo al cargar (recargar o compartir el enlace)", async () => {
    navigation.search = "tab=equipo";
    await renderLoaded();

    expect(tab("Equipo")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("table", { name: "Equipo del establecimiento" })).toBeInTheDocument();
  });

  it("?tab=configuracion abre Configuración y pagos", async () => {
    navigation.search = "tab=configuracion";
    await renderLoaded();

    expect(tab("Configuración y pagos")).toHaveAttribute("aria-selected", "true");
    expect(card("Configuración")).toBeInTheDocument();
  });

  it("una pestaña desconocida cae en Resumen", async () => {
    navigation.search = "tab=nada";
    await renderLoaded();

    expect(tab("Resumen")).toHaveAttribute("aria-selected", "true");
  });

  it("elegir una pestaña la escribe en la URL sin saltar al principio de la página", async () => {
    const ui = await renderLoaded();

    await ui.click(tab("Equipo"));

    expect(navigation.replace).toHaveBeenLastCalledWith("/dashboard/establishments/12?tab=equipo", { scroll: false });
    expect(tab("Equipo")).toHaveAttribute("aria-selected", "true");
    await ui.click(tab("Configuración y pagos"));
    expect(navigation.replace).toHaveBeenLastCalledWith("/dashboard/establishments/12?tab=configuracion", { scroll: false });
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it("volver a Resumen quita el parámetro y respeta los demás", async () => {
    navigation.search = "foo=1&tab=equipo";
    const ui = await renderLoaded();

    await ui.click(tab("Resumen"));

    expect(navigation.replace).toHaveBeenLastCalledWith("/dashboard/establishments/12?foo=1", { scroll: false });
  });

  it("volver a Resumen sin otros parámetros deja la ruta limpia", async () => {
    navigation.search = "tab=equipo";
    const ui = await renderLoaded();

    await ui.click(tab("Resumen"));

    expect(navigation.replace).toHaveBeenLastCalledWith("/dashboard/establishments/12", { scroll: false });
  });

  it("las flechas del teclado pasan de una pestaña a la otra", async () => {
    const ui = await renderLoaded();
    await ui.click(tab("Resumen"));

    await ui.keyboard("{ArrowRight}");
    expect(tab("Equipo")).toHaveAttribute("aria-selected", "true");
    expect(navigation.replace).toHaveBeenLastCalledWith("/dashboard/establishments/12?tab=equipo", { scroll: false });

    await ui.keyboard("{ArrowRight}");
    expect(tab("Suscripción")).toHaveAttribute("aria-selected", "true");
    expect(navigation.replace).toHaveBeenLastCalledWith("/dashboard/establishments/12?tab=suscripcion", { scroll: false });

    await ui.keyboard("{ArrowRight}");
    expect(tab("Configuración y pagos")).toHaveAttribute("aria-selected", "true");

    await ui.keyboard("{ArrowLeft}");
    expect(tab("Suscripción")).toHaveAttribute("aria-selected", "true");
  });

  it("«Suscripción» pide la facturación de ESTE restaurante, y solo cuando se abre", async () => {
    const ui = await renderLoaded();
    expect(billing.getEstablishmentBillingService).not.toHaveBeenCalled();

    await ui.click(tab("Suscripción"));

    expect(await screen.findByText("Estado de la suscripción")).toBeInTheDocument();
    expect(billing.getEstablishmentBillingService).toHaveBeenCalledTimes(1);
    expect(billing.getEstablishmentBillingService).toHaveBeenCalledWith(12);
  });

  it("la pestaña activa se corresponde con su panel (ARIA)", async () => {
    const ui = await renderLoaded();
    await ui.click(tab("Equipo"));

    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", tab("Equipo").id);
    expect(tab("Equipo")).toHaveAttribute("aria-controls", panel.id);
  });
});

describe("EstablishmentDetailPage: editar", () => {
  it("«Editar» abre el diálogo de edición con los datos del establecimiento", async () => {
    const ui = await renderLoaded();

    await ui.click(screen.getByRole("button", { name: "Editar" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Editar establecimiento" })).toBeInTheDocument();
    expect(within(dialog).getByPlaceholderText("Nombre del establecimiento")).toHaveValue("La Parrilla de Juan");
    expect(within(dialog).getByPlaceholderText("País")).toHaveValue("Argentina");
    expect(within(dialog).getByPlaceholderText("Estado")).toHaveValue("Buenos Aires");
    expect(service.getEstablishmentService).not.toHaveBeenCalled();
  });

  it("al guardar manda el cambio sin el dueño, cierra el diálogo y vuelve a pedir el detalle", async () => {
    service.updateEstablishmentService.mockImplementation(async () => {
      service.getEstablishmentPlatformDetailService.mockResolvedValue(
        makePlatformDetail({ establishment: makeDetailEstablishment({ name: "La Parrilla 2" }) })
      );
      return makeDetailEstablishment({ name: "La Parrilla 2" });
    });
    const ui = await renderLoaded();
    await ui.click(screen.getByRole("button", { name: "Editar" }));
    const dialog = await screen.findByRole("dialog");

    await ui.clear(within(dialog).getByPlaceholderText("Nombre del establecimiento"));
    await ui.type(within(dialog).getByPlaceholderText("Nombre del establecimiento"), "La Parrilla 2");
    await ui.click(within(dialog).getByRole("button", { name: "Actualizar" }));

    await waitFor(() => expect(service.updateEstablishmentService).toHaveBeenCalledTimes(1));
    const [id, payload] = service.updateEstablishmentService.mock.calls[0];
    expect(id).toBe(12);
    expect(payload).toMatchObject({ name: "La Parrilla 2", city: "La Plata" });
    expect(payload).not.toHaveProperty("userOwnerId");
    expect(await screen.findByRole("heading", { level: 1, name: "La Parrilla 2" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(detailCalls()).toBe(2);
    expect(toast.success).toHaveBeenCalledWith("Establecimiento actualizado");
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it("si el guardado falla el diálogo queda abierto para reintentar", async () => {
    service.updateEstablishmentService.mockRejectedValue(makeAxiosError(500, "boom"));
    const ui = await renderLoaded();
    await ui.click(screen.getByRole("button", { name: "Editar" }));
    const dialog = await screen.findByRole("dialog");

    await ui.click(within(dialog).getByRole("button", { name: "Actualizar" }));

    await waitFor(() => expect(service.updateEstablishmentService).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("EstablishmentDetailPage: eliminar", () => {
  it("pide confirmación con el nombre y no borra hasta confirmar", async () => {
    const ui = await renderLoaded();

    await ui.click(screen.getByRole("button", { name: "Eliminar" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Se eliminará La Parrilla de Juan");
    expect(dialog).toHaveTextContent("Si ya tiene pedidos, pagos u otro historial no se puede eliminar");
    expect(service.deleteEstablishmentService).not.toHaveBeenCalled();
  });

  it("cancelar no borra ni navega", async () => {
    const ui = await renderLoaded();
    await ui.click(screen.getByRole("button", { name: "Eliminar" }));

    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(service.deleteEstablishmentService).not.toHaveBeenCalled();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it("al confirmar lo borra, avisa y vuelve a la lista sin volver a pedir el detalle (que ya no existe)", async () => {
    const ui = await renderLoaded();
    await ui.click(screen.getByRole("button", { name: "Eliminar" }));

    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/dashboard/establishments"));
    expect(service.deleteEstablishmentService).toHaveBeenCalledWith(12);
    expect(toast.success).toHaveBeenCalledWith("Establecimiento eliminado");
    expect(navigation.push).toHaveBeenCalledTimes(1);
    // no refresh of a record that is gone, so no "not found" flash under the dialog
    expect(detailCalls()).toBe(1);
    expect(screen.queryByText("No encontramos este establecimiento")).not.toBeInTheDocument();
  });

  it("si tiene historial muestra el motivo en español, se queda en la página y puede seguir usándose", async () => {
    service.deleteEstablishmentService.mockRejectedValue(
      makeCodedAxiosError(409, "ESTABLISHMENT_HAS_HISTORY", "Establishment has history and can't be deleted (3 orders)")
    );
    const ui = await renderLoaded();
    await ui.click(screen.getByRole("button", { name: "Eliminar" }));

    await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Eliminar" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("No se puede eliminar: el establecimiento tiene pedidos, pagos u otro historial.")
    );
    expect(navigation.push).not.toHaveBeenCalled();
    // the confirmation stays open (a failure keeps it open for a retry) and the page is still there under it
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByRole("button", { name: "Eliminar" })).toBeEnabled();
    await ui.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(await screen.findByRole("heading", { level: 1, name: "La Parrilla de Juan" })).toBeInTheDocument();
    expect(screen.queryByText("No encontramos este establecimiento")).not.toBeInTheDocument();
  });
});

describe("EstablishmentDetailPage: el usuario de la sesión", () => {
  it("el rol de la cuenta de quien mira no se puede cambiar (el backend lo rechaza)", async () => {
    useAuthStore.setState({ user: makeAdminUser({ id: "m-ana" }) as never });
    const ui = await renderLoaded();
    await ui.click(tab("Equipo"));

    expect(screen.queryByRole("button", { name: "Cambiar rol de Ana García" })).not.toBeInTheDocument();
    // the owner, who is not the logged-in user, keeps the pill
    expect(screen.getByRole("button", { name: "Cambiar rol de Juan Pérez" })).toBeInTheDocument();
  });
});
