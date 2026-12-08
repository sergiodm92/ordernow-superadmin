import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const billing = vi.hoisted(() => ({
  getPaymentClaimsPageService: vi.fn(),
  getPendingPaymentClaimsCountService: vi.fn(),
  getPaymentClaimReceiptService: vi.fn(),
  getEstablishmentBillingService: vi.fn(),
  confirmPaymentClaimService: vi.fn(),
  rejectPaymentClaimService: vi.fn(),
  BILLING_PAGE_SIZE: 20,
  RECEIPT_UPLOAD_TIMEOUT_MS: 60_000,
}));
vi.mock("@/modules/billing/services/billingService", () => billing);

const establishments = vi.hoisted(() => ({ getEstablishmentsOverviewService: vi.fn() }));
vi.mock("@/modules/admin/services/establishmentService", () => establishments);

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// The page reads `?restaurante=<id>` from the URL.
const navigation = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navigation.search),
  usePathname: () => "/dashboard/payment-claims",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import PaymentClaimsPage from "@/app/(dashboard)/dashboard/payment-claims/page";
import { makeAxiosError } from "../../../helpers/rbac";
import { makeBilling, makePage, makePaymentClaim } from "../../../helpers/billing";
import { makeOverview } from "../../../helpers/establishments";

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PaymentClaimsPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const lastQuery = () => billing.getPaymentClaimsPageService.mock.calls.at(-1)?.[0];
const rowOf = async (text: string) => (await screen.findByText(text)).closest("tr") as HTMLElement;

const older = makePaymentClaim({ id: "claim-old", establishmentId: 15, establishmentName: "La Pizzería", ownerName: "Ana García", ownerEmail: "ana@pizzeria.com", submittedByName: "Ana García", submittedByEmail: "ana@pizzeria.com", submittedAt: "2026-11-30T12:00:00.000Z", note: null });
const newer = makePaymentClaim({ id: "claim-new" });

beforeEach(() => {
  vi.clearAllMocks();
  navigation.search = "";
  billing.getPaymentClaimsPageService.mockResolvedValue(makePage([older, newer]));
  billing.getPendingPaymentClaimsCountService.mockResolvedValue(2);
  billing.getEstablishmentBillingService.mockResolvedValue(makeBilling());
  establishments.getEstablishmentsOverviewService.mockResolvedValue([
    makeOverview({ id: 12, name: "La Parrilla" }),
    makeOverview({ id: 15, name: "La Pizzería" }),
  ]);
});

describe("PaymentClaimsPage: la bandeja", () => {
  it("pide la cola PENDING desde la página 0 y explica la gracia de 5 días", async () => {
    renderPage();

    await screen.findByText("La Parrilla");
    expect(screen.getByRole("heading", { level: 1, name: "Comprobantes" })).toBeInTheDocument();
    expect(billing.getPaymentClaimsPageService).toHaveBeenCalledWith({ page: 0, size: 20, status: "PENDING" });
    expect(screen.getByRole("note")).toHaveTextContent("Un comprobante pendiente no estira la gracia: confírmalo antes de que pasen 5 días del fin del ciclo.");
    expect(screen.getByRole("note")).toHaveTextContent("el período nuevo arranca ese día");
    expect(screen.getByText("2 comprobantes en total")).toBeInTheDocument();
  });

  it("respeta el orden del servidor (el pendiente más antiguo primero): no reordena", async () => {
    renderPage();

    await screen.findByText("La Parrilla");
    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("La Pizzería")).toBeInTheDocument();
    expect(within(rows[1]).getByText("La Parrilla")).toBeInTheDocument();
  });

  it("cada fila muestra el restaurante (enlace a su suscripción), el dueño, cuándo, la nota y el estado", async () => {
    renderPage();

    const row = await rowOf("Transferencia del Banco Nación, 1 mes del plan Pro");
    expect(within(row).getByRole("link", { name: "La Parrilla" })).toHaveAttribute("href", "/dashboard/establishments/12?tab=suscripcion");
    expect(within(row).getByText("Juan Pérez")).toBeInTheDocument();
    expect(within(row).getByText("juan@laparrilla.com")).toBeInTheDocument();
    expect(within(row).getByText(/2026/)).toBeInTheDocument();
    expect(within(row).getByText("Pendiente")).toBeInTheDocument();
    // Without a note, a dash.
    expect(within(await rowOf("La Pizzería")).getAllByText("—").length).toBeGreaterThan(0);
  });

  describe("la columna «Plan pedido»", () => {
    // The cell of a row under a column header (the headers and the cells of a row are in the same order).
    const cellUnder = (row: HTMLElement, header: string) => {
      const index = screen.getAllByRole("columnheader").findIndex((cell) => cell.textContent === header);
      expect(index).toBeGreaterThanOrEqual(0);
      return within(row).getAllByRole("cell")[index];
    };

    it("shows the plan and the months the restaurant asked for", async () => {
      billing.getPaymentClaimsPageService.mockResolvedValue(
        makePage([makePaymentClaim({ id: "claim-light", establishmentName: "El Fogón", requestedPlanType: "LIGHT", requestedMonths: 12 })])
      );
      renderPage();

      const cell = cellUnder(await rowOf("El Fogón"), "Plan pedido");
      expect(within(cell).getByText("Light")).toBeInTheDocument();
      expect(within(cell).getByText("12 meses")).toBeInTheDocument();
    });

    it("writes one month in the singular", async () => {
      billing.getPaymentClaimsPageService.mockResolvedValue(
        makePage([makePaymentClaim({ id: "claim-pro", establishmentName: "El Fogón", requestedPlanType: "PRO", requestedMonths: 1 })])
      );
      renderPage();

      const cell = cellUnder(await rowOf("El Fogón"), "Plan pedido");
      expect(within(cell).getByText("Pro")).toBeInTheDocument();
      expect(within(cell).getByText("1 mes")).toBeInTheDocument();
    });

    it("shows a neutral dash for an old receipt that asked for nothing", async () => {
      billing.getPaymentClaimsPageService.mockResolvedValue(makePage([older]));
      renderPage();

      const cell = cellUnder(await rowOf("La Pizzería"), "Plan pedido");
      expect(cell).toHaveTextContent("—");
      expect(within(cell).queryByText(/mes/)).not.toBeInTheDocument();
    });
  });

  it("un pendiente ofrece ver, confirmar y rechazar; uno revisado solo ver, y muestra quién y el motivo", async () => {
    billing.getPaymentClaimsPageService.mockResolvedValue(
      makePage([
        newer,
        makePaymentClaim({
          id: "claim-rejected",
          establishmentName: "El Fogón",
          status: "REJECTED",
          reviewedAt: "2026-12-04T10:00:00.000Z",
          reviewedByEmail: "root@ordernow.com",
          rejectReason: "El monto no coincide",
        }),
      ])
    );
    renderPage();

    const pending = await rowOf("La Parrilla");
    expect(within(pending).getByRole("button", { name: "Ver el comprobante de La Parrilla" })).toBeInTheDocument();
    expect(within(pending).getByRole("button", { name: "Confirmar el pago de La Parrilla" })).toBeInTheDocument();
    expect(within(pending).getByRole("button", { name: "Rechazar el comprobante de La Parrilla" })).toBeInTheDocument();

    const rejected = await rowOf("El Fogón");
    expect(within(rejected).getByText("Rechazado")).toBeInTheDocument();
    expect(within(rejected).getByText("Motivo: El monto no coincide")).toBeInTheDocument();
    expect(within(rejected).getByText(/root@ordernow\.com/)).toBeInTheDocument();
    expect(within(rejected).getByRole("button", { name: "Ver el comprobante de El Fogón" })).toBeInTheDocument();
    expect(within(rejected).queryByRole("button", { name: /Confirmar/ })).not.toBeInTheDocument();
    expect(within(rejected).queryByRole("button", { name: /Rechazar/ })).not.toBeInTheDocument();
  });

  it("«Confirmar» abre el diálogo de confirmar con el restaurante del comprobante", async () => {
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Confirmar el pago de La Parrilla" }));

    expect(await screen.findByRole("heading", { name: "Confirmar pago" })).toBeInTheDocument();
    await waitFor(() => expect(billing.getEstablishmentBillingService).toHaveBeenCalledWith(12));
  });

  it("«Rechazar» abre el diálogo de rechazo", async () => {
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Rechazar el comprobante de La Parrilla" }));

    expect(await screen.findByRole("heading", { name: "Rechazar el comprobante" })).toBeInTheDocument();
  });
});

describe("PaymentClaimsPage: filtros y páginas", () => {
  it("el filtro de estado muestra cuántos pendientes hay y cambia la consulta, volviendo a la página 0", async () => {
    billing.getPaymentClaimsPageService.mockResolvedValue(makePage([newer], { totalElements: 41, totalPages: 3 }));
    const ui = renderPage();

    const pendingButton = await screen.findByRole("button", { name: "Pendientes (2)" });
    expect(pendingButton).toHaveAttribute("aria-pressed", "true");
    await ui.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 1, size: 20, status: "PENDING" }));

    await ui.click(screen.getByRole("button", { name: "Rechazados" }));

    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, status: "REJECTED" }));
    expect(screen.getByRole("button", { name: "Rechazados" })).toHaveAttribute("aria-pressed", "true");

    await ui.click(screen.getByRole("button", { name: "Todos" }));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, status: "ALL" }));
  });

  it("?restaurante= abre la bandeja de ese restaurante", async () => {
    navigation.search = "restaurante=12";
    renderPage();

    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, status: "PENDING", establishmentId: 12 }));
    expect(billing.getPaymentClaimsPageService).not.toHaveBeenCalledWith({ page: 0, size: 20, status: "PENDING" });
  });

  it("«Limpiar» vuelve a la cola PENDING de todos", async () => {
    navigation.search = "restaurante=12";
    const ui = renderPage();
    await waitFor(() => expect(lastQuery()).toMatchObject({ establishmentId: 12 }));

    await ui.click(await screen.findByRole("button", { name: /Limpiar/ }));

    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, status: "PENDING" }));
  });

  it("sin pendientes dice que no hay nada por revisar y ofrece ver todos los estados", async () => {
    billing.getPaymentClaimsPageService.mockResolvedValue(makePage([]));
    billing.getPendingPaymentClaimsCountService.mockResolvedValue(0);
    const ui = renderPage();

    expect(await screen.findByText("Nada por revisar")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pendientes" })).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Ver todos los estados" }));

    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, status: "ALL" }));
  });

  it("si falla la carga lo dice y deja reintentar", async () => {
    billing.getPaymentClaimsPageService.mockRejectedValueOnce(makeAxiosError(500, "boom"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los comprobantes.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByText("La Parrilla")).toBeInTheDocument();
  });

  it("sin el contador (un backend sin la ruta) la página funciona igual", async () => {
    billing.getPendingPaymentClaimsCountService.mockRejectedValue(makeAxiosError(404, "Cannot GET"));
    renderPage();

    expect(await screen.findByText("La Parrilla")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pendientes" })).toHaveAttribute("aria-pressed", "true");
  });
});
