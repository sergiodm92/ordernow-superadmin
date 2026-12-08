import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const billing = vi.hoisted(() => ({
  getGrantsPageService: vi.fn(),
  createGrantsService: vi.fn(),
  revokeGrantService: vi.fn(),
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

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import GrantsPage from "@/app/(dashboard)/dashboard/grants/page";
import { makeAxiosError, makeCodedAxiosError } from "../../../helpers/rbac";
import { makeGrant, makePage } from "../../../helpers/billing";
import { makeOverview } from "../../../helpers/establishments";
import { makeAdminUser } from "../../../helpers/users";

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GrantsPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const lastQuery = () => billing.getGrantsPageService.mock.calls.at(-1)?.[0];

const active = makeGrant({ id: "g-active", establishmentName: "La Parrilla" });
const scheduled = makeGrant({ id: "g-scheduled", establishmentName: "La Cantina", state: "SCHEDULED", type: "PERCENT_DISCOUNT", planType: null, percent: 30, reason: "Descuento de apertura" });
const ended = makeGrant({ id: "g-ended", establishmentName: "El Fogón", state: "ENDED" });
const revoked = makeGrant({
  id: "g-revoked",
  establishmentName: "La Pizzería",
  state: "REVOKED",
  revokedAt: "2026-12-04T16:00:00.000Z",
  revokedByEmail: "root@ordernow.com",
  revokeReason: "Se otorgó al local equivocado",
});

beforeEach(() => {
  vi.clearAllMocks();
  billing.getGrantsPageService.mockResolvedValue(makePage([active, scheduled, ended, revoked]));
  billing.revokeGrantService.mockResolvedValue(makeGrant({ state: "REVOKED" }));
  establishments.getEstablishmentsOverviewService.mockResolvedValue([
    makeOverview({ id: 12, name: "La Parrilla" }),
    makeOverview({ id: 15, name: "La Pizzería" }),
  ]);
  users.getUsersPageService.mockResolvedValue({ data: [makeAdminUser()], total: 1, page: 1, size: 20 });
});

describe("GrantsPage: la tabla", () => {
  it("pide la página 0 sin filtros vacíos y muestra tipo, plan o porcentaje, estado y motivo", async () => {
    renderPage();

    await screen.findByText("Descuento de apertura");
    expect(screen.getByRole("heading", { level: 1, name: "Bonificaciones" })).toBeInTheDocument();
    expect(billing.getGrantsPageService).toHaveBeenCalledWith({ page: 0, size: 20 });
    expect(screen.getByText("4 bonificaciones en total")).toBeInTheDocument();

    const percentRow = screen.getByText("Descuento de apertura").closest("tr") as HTMLElement;
    expect(within(percentRow).getByText("30 %")).toBeInTheDocument();
    expect(within(percentRow).getByText("Programada")).toBeInTheDocument();
    const freeRow = screen.getByText("La Parrilla").closest("tr") as HTMLElement;
    expect(within(freeRow).getByText("Meses gratis")).toBeInTheDocument();
    expect(within(freeRow).getByText("Vigente")).toBeInTheDocument();
  });

  it("una revocada muestra quién, cuándo y por qué", async () => {
    renderPage();

    const row = (await screen.findByText("La Pizzería")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Revocada")).toBeInTheDocument();
    // Who revoked it (the same super admin granted it: the email also sits in the "Otorgada por" column).
    expect(within(row).getByText(/\d{2}\/12\/2026 · root@ordernow\.com/)).toBeInTheDocument();
    expect(within(row).getByText("Se otorgó al local equivocado")).toBeInTheDocument();
  });

  it("solo las vigentes y las programadas se pueden revocar", async () => {
    renderPage();
    await screen.findByText("La Pizzería");

    expect(screen.getByRole("button", { name: "Revocar la bonificación de La Parrilla" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revocar la bonificación de La Cantina" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revocar la bonificación de El Fogón" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revocar la bonificación de La Pizzería" })).not.toBeInTheDocument();
  });
});

describe("GrantsPage: revocar", () => {
  it("abre el diálogo de esa bonificación, pide el motivo y revoca con su id", async () => {
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Revocar la bonificación de La Cantina" }));
    expect(await screen.findByRole("heading", { name: "Revocar la bonificación" })).toBeInTheDocument();
    expect(screen.getByText(/30 % de descuento para La Cantina/)).toBeInTheDocument();

    await ui.type(screen.getByLabelText("Motivo de la revocación"), "Se acabó la campaña");
    await ui.click(screen.getByRole("button", { name: "Revocar" }));

    await waitFor(() => expect(billing.revokeGrantService).toHaveBeenCalledWith("g-scheduled", "Se acabó la campaña"));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Bonificación revocada"));
  });

  it("si ya estaba revocada (409) lo explica y deja el diálogo abierto", async () => {
    billing.revokeGrantService.mockRejectedValue(makeCodedAxiosError(409, "SUBSCRIPTION_GRANT_ALREADY_REVOKED", "already"));
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Revocar la bonificación de La Parrilla" }));
    await ui.type(await screen.findByLabelText("Motivo de la revocación"), "Otra vez");
    await ui.click(screen.getByRole("button", { name: "Revocar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("ya estaba revocada");
  });
});

describe("GrantsPage: filtros a parámetros de la consulta", () => {
  it("tipo y estado viajan con el valor del backend", async () => {
    const ui = renderPage();
    await screen.findByText("Descuento de apertura");

    await ui.click(screen.getByRole("combobox", { name: "Tipo" }));
    await ui.click(await screen.findByRole("option", { name: "Descuento" }));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, type: "PERCENT_DISCOUNT" }));

    await ui.click(screen.getByRole("combobox", { name: "Estado" }));
    await ui.click(await screen.findByRole("option", { name: "Programada" }));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, type: "PERCENT_DISCOUNT", state: "SCHEDULED" }));
  });

  it("restaurante y dueño viajan con su id, y «Limpiar» los quita", async () => {
    const ui = renderPage();
    await screen.findByText("Descuento de apertura");

    await ui.click(screen.getByRole("combobox", { name: "Filtrar por restaurante" }));
    await ui.click(await screen.findByText("La Pizzería · La Plata"));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, establishmentId: 15 }));

    await ui.click(await screen.findByRole("button", { name: "Limpiar" }));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20 }));
  });
});

describe("GrantsPage: paginación, vacío y error", () => {
  it("siguiente pide la página 1 (base 0)", async () => {
    billing.getGrantsPageService.mockResolvedValue(makePage([active], { totalElements: 25, totalPages: 2 }));
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Siguiente" }));

    await waitFor(() => expect(lastQuery()).toEqual({ page: 1, size: 20 }));
  });

  it("sin bonificaciones invita a crear la primera, que abre el diálogo", async () => {
    billing.getGrantsPageService.mockResolvedValue(makePage([]));
    const ui = renderPage();

    expect(await screen.findByText("Sin bonificaciones")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Crear la primera" }));

    expect(await screen.findByRole("heading", { name: "Nueva bonificación" })).toBeInTheDocument();
  });

  it("con filtros y sin resultados no ofrece crear", async () => {
    const ui = renderPage();
    await screen.findByText("Descuento de apertura");
    billing.getGrantsPageService.mockResolvedValue(makePage([]));

    await ui.click(screen.getByRole("combobox", { name: "Estado" }));
    await ui.click(await screen.findByRole("option", { name: "Finalizada" }));

    expect(await screen.findByText("Ninguna bonificación coincide con los filtros.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Crear la primera" })).not.toBeInTheDocument();
  });

  it("un error de carga se dice y se puede reintentar", async () => {
    billing.getGrantsPageService.mockRejectedValueOnce(makeAxiosError(500, "boom"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar las bonificaciones.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByText("Descuento de apertura")).toBeInTheDocument();
  });
});

describe("GrantsPage: crear", () => {
  it("«Nueva bonificación» abre el diálogo; con un restaurante filtrado lo trae elegido", async () => {
    const ui = renderPage();
    await screen.findByText("Descuento de apertura");

    await ui.click(screen.getByRole("combobox", { name: "Filtrar por restaurante" }));
    await ui.click(await screen.findByText("La Pizzería · La Plata"));
    await waitFor(() => expect(lastQuery().establishmentId).toBe(15));
    await ui.click(screen.getByRole("button", { name: "Nueva bonificación" }));

    expect(await screen.findByRole("heading", { name: "Nueva bonificación" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Quitar La Pizzería · La Plata" })).toBeInTheDocument();
  });
});
