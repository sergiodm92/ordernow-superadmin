import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const billing = vi.hoisted(() => ({
  getEstablishmentBillingService: vi.fn(),
  registerPaymentService: vi.fn(),
  uploadReceiptService: vi.fn(),
  getReceiptService: vi.fn(),
  voidPaymentService: vi.fn(),
  createGrantsService: vi.fn(),
  revokeGrantService: vi.fn(),
  getPaymentClaimsPageService: vi.fn(),
  BILLING_PAGE_SIZE: 20,
  RECEIPT_UPLOAD_TIMEOUT_MS: 60_000,
}));
vi.mock("@/modules/billing/services/billingService", () => billing);

const establishments = vi.hoisted(() => ({ getEstablishmentsOverviewService: vi.fn() }));
vi.mock("@/modules/admin/services/establishmentService", () => establishments);

const users = vi.hoisted(() => ({ getUsersPageService: vi.fn(), getUserByIdService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...users,
}));

// The grant dialog reads the plans (only the active ones can be given).
vi.mock("@/modules/admin/services/planService", () => ({
  getPlansService: vi.fn().mockResolvedValue([]),
  createPlanService: vi.fn(),
  updatePlanService: vi.fn(),
  deletePlanService: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { EstablishmentSubscriptionTab } from "@/modules/billing/components/EstablishmentSubscriptionTab";
import { makeAxiosError } from "../../helpers/rbac";
import { makeBilling, makeGrant, makeLockedBilling, makePage, makePayment, makePaymentClaim, makeReceipt } from "../../helpers/billing";
import { makeOverview } from "../../helpers/establishments";

const renderTab = (establishmentId = 12) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EstablishmentSubscriptionTab establishmentId={establishmentId} />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  billing.getEstablishmentBillingService.mockResolvedValue(makeBilling());
  billing.getPaymentClaimsPageService.mockResolvedValue(makePage([]));
  establishments.getEstablishmentsOverviewService.mockResolvedValue([makeOverview({ id: 12, name: "La Parrilla" })]);
  users.getUsersPageService.mockResolvedValue({ data: [], total: 0, page: 1, size: 20 });
});

describe("EstablishmentSubscriptionTab: estado de la suscripción", () => {
  it("pide la facturación del restaurante y, mientras carga, avisa con un estado accesible", async () => {
    renderTab(12);

    expect(screen.getByRole("status", { name: "Cargando la suscripción" })).toBeInTheDocument();
    await screen.findByText("Estado de la suscripción");
    expect(billing.getEstablishmentBillingService).toHaveBeenCalledWith(12);
  });

  // The value that sits next to a label of the state card's definition list.
  const valueOf = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;

  it("muestra el estado, el plan, hasta cuándo cubre, de dónde viene y el dueño", async () => {
    renderTab();

    expect(await screen.findByText("Activo")).toBeInTheDocument();
    expect(screen.getByText(/Tiene un plan pago en vigencia/)).toBeInTheDocument();
    expect(valueOf("Plan")).toHaveTextContent("Pro");
    expect(valueOf("Cubierto hasta")).toHaveTextContent(/de marzo de 2027/);
    expect(valueOf("Origen")).toHaveTextContent("Pago registrado a mano");
    expect(valueOf("Dueño")).toHaveTextContent("juan@laparrilla.com");
  });

  it("a restaurant on the FREE plan reads as 'Free' with a readable source, not as a raw enum", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({
        entitlement: { ...makeBilling().entitlement, state: "ACTIVE", source: "FREE_PLAN", planType: "FREE", coveredUntil: null, paymentId: null },
      })
    );
    renderTab();

    expect(await screen.findByText("Activo")).toBeInTheDocument();
    expect(valueOf("Plan")).toHaveTextContent("Free");
    expect(valueOf("Origen")).toHaveTextContent("Plan Free (sin suscripción, pago ni bonificación)");
    expect(screen.queryByText("FREE_PLAN")).not.toBeInTheDocument();
  });

  it("un restaurante bloqueado lo dice con un aviso y no inventa una fecha de cobertura", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(makeLockedBilling());
    renderTab();

    expect(await screen.findByText("Bloqueado")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Sigue bloqueado hasta que registres un pago, confirmes un comprobante que mande o le des meses gratis");
    expect(valueOf("Cubierto hasta")).toHaveTextContent("—");
    expect(valueOf("Plan")).toHaveTextContent("—");
  });

  it("dice que la suscripción está cancelada y el día en que termina, mientras la cancelación está pendiente", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({
        entitlement: { ...makeBilling().entitlement, state: "ENDING", coveredUntil: "2027-01-04T15:00:00.000Z" },
        cancellation: { requestedAt: "2026-12-05T15:30:00.000Z", endsAt: "2027-01-04T15:00:00.000Z" },
      })
    );
    renderTab();

    expect(await screen.findByText("Por terminar")).toBeInTheDocument();
    const notice = screen.getByRole("note");
    expect(notice).toHaveTextContent("La suscripción está cancelada. Termina el 4 de enero de 2027.");
    expect(notice).toHaveTextContent("El dueño puede volver a suscribirse desde su panel antes de esa fecha");
    expect(notice).toHaveTextContent("si registrás un pago o una bonificación que cubra después de esa fecha, la cancelación se anula");
  });

  it.each([
    ["sin cancelación", null],
    ["con un backend que todavía no manda la cancelación", undefined],
  ])("no dice nada de una cancelación %s", async (_case, cancellation) => {
    billing.getEstablishmentBillingService.mockResolvedValue(makeBilling({ cancellation: cancellation as never }));
    renderTab();

    await screen.findByText("Activo");
    expect(screen.queryByText(/La suscripción está cancelada/)).not.toBeInTheDocument();
  });

  it.each([
    ["GRACE", "En gracia"],
    ["ENDING", "Por terminar"],
    ["BONIFIED", "Bonificado"],
  ])("el estado %s se llama %s", async (state, label) => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ entitlement: { ...makeBilling().entitlement, state: state as never } })
    );
    renderTab();

    expect(await screen.findByText(label)).toBeInTheDocument();
  });

  it("una suscripción de un proveedor no tiene fecha de fin y lo explica", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ entitlement: { ...makeBilling().entitlement, source: "SUBSCRIPTION", coveredUntil: null } })
    );
    renderTab();

    expect(await screen.findByText("Sin fecha de fin (lo renueva un proveedor)")).toBeInTheDocument();
    expect(screen.getByText("Suscripción del dueño (la cobra Stripe o Mercado Pago, o es un plan asignado por OrderNow)")).toBeInTheDocument();
  });

  it("un plan asignado por OrderNow vence por ciclo: muestra hasta cuándo cubre, y la gracia dice que son 5 días", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ entitlement: { ...makeBilling().entitlement, state: "GRACE", source: "SUBSCRIPTION", coveredUntil: "2027-01-10T15:00:00.000Z" } })
    );
    renderTab();

    expect(await screen.findByText("En gracia")).toBeInTheDocument();
    expect(valueOf("Cubierto hasta")).toHaveTextContent(/de enero de 2027/);
    expect(screen.getByText(/son 5 días desde que terminó; después queda bloqueado/)).toBeInTheDocument();
    expect(screen.queryByText(/7 días/)).not.toBeInTheDocument();
  });
});

describe("EstablishmentSubscriptionTab: comprobante pendiente", () => {
  it("pide en silencio el comprobante PENDING de ESTE restaurante (página 0, de a uno)", async () => {
    renderTab(12);

    await screen.findByText("Estado de la suscripción");
    await waitFor(() =>
      expect(billing.getPaymentClaimsPageService).toHaveBeenCalledWith({ page: 0, size: 1, status: "PENDING", establishmentId: 12 }, { silent: true })
    );
  });

  it("si el restaurante mandó uno, lo avisa con un enlace a Comprobantes filtrado por el restaurante", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(makeLockedBilling());
    billing.getPaymentClaimsPageService.mockResolvedValue(makePage([makePaymentClaim()]));
    renderTab(12);

    const notice = await screen.findByText(/mandó un comprobante de transferencia el/);
    expect(notice).toHaveTextContent("03/12/2026");
    expect(screen.getByRole("link", { name: "Revisar el comprobante" })).toHaveAttribute("href", "/dashboard/payment-claims?restaurante=12");
    expect(screen.getByText(/Si registras el pago a mano, quedaría duplicado/)).toBeInTheDocument();
  });

  it.each([
    ["sin comprobante pendiente", () => billing.getPaymentClaimsPageService.mockResolvedValue(makePage([]))],
    ["con un backend que no tiene la ruta (404)", () => billing.getPaymentClaimsPageService.mockRejectedValue(makeAxiosError(404, "Cannot GET"))],
  ])("no dice nada %s", async (_case, arrange) => {
    arrange();
    renderTab();

    await screen.findByText("Activo");
    await waitFor(() => expect(billing.getPaymentClaimsPageService).toHaveBeenCalled());
    expect(screen.queryByText(/mandó un comprobante/)).not.toBeInTheDocument();
  });
});

describe("EstablishmentSubscriptionTab: bonificaciones", () => {
  it("sin ninguna lo dice", async () => {
    renderTab();

    expect(await screen.findByText("No tiene bonificaciones vigentes ni programadas.")).toBeInTheDocument();
  });

  it("lista las vigentes y programadas con su motivo y ofrece revocarlas", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({
        grants: [makeGrant(), makeGrant({ id: "g2", type: "PERCENT_DISCOUNT", planType: null, percent: 30, state: "SCHEDULED", reason: "Descuento de apertura" })],
      })
    );
    const ui = renderTab();

    const list = await screen.findByRole("list", { name: "Bonificaciones del restaurante" });
    expect(within(list).getByText("Plan Pro gratis")).toBeInTheDocument();
    expect(within(list).getByText("30 % de descuento")).toBeInTheDocument();
    expect(within(list).getByText("Programada")).toBeInTheDocument();
    expect(within(list).getByText("Descuento de apertura")).toBeInTheDocument();

    await ui.click(within(list).getByRole("button", { name: "Revocar la bonificación: 30 % de descuento" }));
    expect(await screen.findByRole("heading", { name: "Revocar la bonificación" })).toBeInTheDocument();
  });

  it("enlaza a la lista completa", async () => {
    renderTab();

    expect(await screen.findByRole("link", { name: "Ver todas" })).toHaveAttribute("href", "/dashboard/grants");
  });
});

describe("EstablishmentSubscriptionTab: cotización", () => {
  it("lista el precio mensual de cada plan y marca el que no tiene precio", async () => {
    renderTab();

    const list = await screen.findByRole("list", { name: "Precios de lista" });
    expect(within(list).getByText("Basic")).toBeInTheDocument();
    expect(within(list).getAllByText(/por mes/)).toHaveLength(2);
    expect(within(list).getByText("Sin precio")).toBeInTheDocument();
    expect(screen.getByText("Un pago registrado ahora no lleva descuento.")).toBeInTheDocument();
  });

  it("con un descuento vigente dice cuánto", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ quote: { ...makeBilling().quote, discount: { discountPercent: 50, discountSource: "GRANT", grantId: "g1" } } })
    );
    renderTab();

    expect(await screen.findByText("Un pago registrado ahora lleva 50 % de descuento por una bonificación vigente.")).toBeInTheDocument();
  });
});

describe("EstablishmentSubscriptionTab: últimos pagos", () => {
  it("sin pagos lo dice", async () => {
    renderTab();

    expect(await screen.findByText("Todavía no se registró ningún pago de este restaurante.")).toBeInTheDocument();
  });

  it("la tabla no repite el restaurante ni el dueño y ofrece las mismas acciones que la página de pagos", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ payments: [makePayment({ receipt: makeReceipt() })] })
    );
    renderTab();

    await screen.findByText("Se muestran los últimos 10 pagos registrados a mano.");
    expect(screen.queryByRole("columnheader", { name: "Restaurante" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Dueño" })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Cobrado" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver el comprobante del pago de La Parrilla" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anular el pago de La Parrilla" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver todos los pagos" })).toHaveAttribute("href", "/dashboard/payments");
  });
});

describe("EstablishmentSubscriptionTab: atajos", () => {
  it("«Registrar pago» abre el diálogo con este restaurante ya elegido y su cotización", async () => {
    const ui = renderTab(12);

    await ui.click(await screen.findByRole("button", { name: "Registrar pago" }));

    expect(await screen.findByRole("heading", { name: "Registrar pago" })).toBeInTheDocument();
    await waitFor(() => expect((screen.getByLabelText("Plan") as HTMLSelectElement).value).toBe("PRO"));
    expect((screen.getByLabelText("Monto recibido (ARS)") as HTMLInputElement).value).toBe("50000");
    expect(await screen.findByRole("combobox", { name: "Restaurante" })).toHaveTextContent("La Parrilla · La Plata");
  });

  it("«Dar bonificación» abre el diálogo con este restaurante ya elegido", async () => {
    const ui = renderTab(12);

    await ui.click(await screen.findByRole("button", { name: "Dar bonificación" }));

    expect(await screen.findByRole("heading", { name: "Nueva bonificación" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Quitar La Parrilla · La Plata" })).toBeInTheDocument();
  });
});

describe("EstablishmentSubscriptionTab: errores", () => {
  it("un 404 dice que el servidor no encontró el restaurante", async () => {
    billing.getEstablishmentBillingService.mockRejectedValue(makeAxiosError(404, "not found"));
    renderTab();

    expect(await screen.findByText("El servidor no encontró este restaurante.")).toBeInTheDocument();
  });

  it("otro error dice que no se pudo cargar y deja reintentar", async () => {
    billing.getEstablishmentBillingService.mockRejectedValueOnce(makeAxiosError(500, "boom"));
    const ui = renderTab();

    expect(await screen.findByText("No se pudo cargar la suscripción del restaurante.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByText("Estado de la suscripción")).toBeInTheDocument();
  });
});
