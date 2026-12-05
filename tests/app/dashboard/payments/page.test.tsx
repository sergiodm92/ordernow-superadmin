import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const billing = vi.hoisted(() => ({
  getPaymentsPageService: vi.fn(),
  getEstablishmentBillingService: vi.fn(),
  registerPaymentService: vi.fn(),
  uploadReceiptService: vi.fn(),
  getReceiptService: vi.fn(),
  voidPaymentService: vi.fn(),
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

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import PaymentsPage from "@/app/(dashboard)/dashboard/payments/page";
import { makeAxiosError } from "../../../helpers/rbac";
import { makeBilling, makePage, makePayment, makeProviderPayment, makeReceipt } from "../../../helpers/billing";
import { makeOverview } from "../../../helpers/establishments";
import { makeAdminUser } from "../../../helpers/users";

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PaymentsPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const lastQuery = () => billing.getPaymentsPageService.mock.calls.at(-1)?.[0];
const rowOf = async (text: string) => (await screen.findByText(text)).closest("tr") as HTMLElement;

const discounted = makePayment({
  id: "pay-discounted",
  establishmentName: "La Cantina",
  ownerEmail: "ana@cantina.com",
  amount: 120000,
  listAmount: 150000,
  discountPercent: 20,
  discountSource: "GRANT",
  receipt: makeReceipt(),
});
const voided = makePayment({ id: "pay-voided", establishmentName: "El Fogón", status: "VOIDED", voidedAt: "2026-12-04T16:00:00.000Z", voidReason: "Duplicado" });
const provider = makeProviderPayment();

beforeEach(() => {
  vi.clearAllMocks();
  billing.getPaymentsPageService.mockResolvedValue(makePage([makePayment()]));
  billing.getEstablishmentBillingService.mockResolvedValue(makeBilling());
  billing.getPaymentClaimsPageService.mockResolvedValue(makePage([]));
  establishments.getEstablishmentsOverviewService.mockResolvedValue([
    makeOverview({ id: 12, name: "La Parrilla" }),
    makeOverview({ id: 15, name: "La Pizzería" }),
  ]);
  users.getUsersPageService.mockResolvedValue({
    data: [makeAdminUser({ id: "owner-ana", firstName: "Ana", lastName: "García", email: "ana@example.com" })],
    total: 1,
    page: 1,
    size: 20,
  });
});

describe("PaymentsPage: la tabla", () => {
  it("pide la primera página (0) sin filtros vacíos y muestra el encabezado", async () => {
    renderPage();

    await screen.findByText("juan@laparrilla.com");
    expect(screen.getByRole("heading", { level: 1, name: "Pagos" })).toBeInTheDocument();
    expect(billing.getPaymentsPageService).toHaveBeenCalledWith({ page: 0, size: 20 });
    expect(screen.getByText("1 pago en total")).toBeInTheDocument();
  });

  it("cada fila muestra restaurante, dueño, plan, período, método, fecha, estado y comprobante", async () => {
    renderPage();

    const row = await rowOf("juan@laparrilla.com");
    expect(within(row).getByText("La Parrilla")).toBeInTheDocument();
    expect(within(row).getByText("Pro")).toBeInTheDocument();
    expect(within(row).getByText("Transferencia bancaria")).toBeInTheDocument();
    expect(within(row).getByText("Cobrado")).toBeInTheDocument();
    expect(within(row).getByText("No")).toBeInTheDocument();
    // Without a discount the list price is not struck and equals what was charged: two cells, one amount.
    expect(within(row).getAllByText(/\$\s?150\.000,00/)).toHaveLength(2);
    expect(row.querySelector("s")).toBeNull();
  });

  it("un pago con descuento tacha el precio de lista, muestra el porcentaje y el origen, y lo cobrado", async () => {
    billing.getPaymentsPageService.mockResolvedValue(makePage([discounted]));
    renderPage();

    const row = await rowOf("ana@cantina.com");
    expect(row.querySelector("s")).toHaveTextContent(/150\.000,00/);
    expect(within(row).getByText("Precio de lista tachado:")).toBeInTheDocument();
    expect(within(row).getByText("-20 % · Bonificación")).toBeInTheDocument();
    expect(within(row).getByText(/\$\s?120\.000,00/)).toBeInTheDocument();
    expect(within(row).getByText("Sí")).toBeInTheDocument();
  });

  it("un pago de un proveedor no nombra restaurante ni dueño, y su método es el proveedor", async () => {
    billing.getPaymentsPageService.mockResolvedValue(makePage([provider]));
    renderPage();

    const row = (await screen.findByText("Sin restaurante")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Stripe")).toBeInTheDocument();
  });
});

describe("PaymentsPage: acciones de fila", () => {
  it("un pago manual cobrado con comprobante: ver, reemplazar y anular", async () => {
    billing.getPaymentsPageService.mockResolvedValue(makePage([discounted]));
    renderPage();
    await screen.findByText("ana@cantina.com");

    expect(screen.getByRole("button", { name: "Ver el comprobante del pago de La Cantina" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reemplazar el comprobante del pago de La Cantina" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anular el pago de La Cantina" })).toBeInTheDocument();
  });

  it("sin comprobante no hay «ver» y la acción es «subir»", async () => {
    renderPage();
    await screen.findByText("juan@laparrilla.com");

    expect(screen.queryByRole("button", { name: /Ver el comprobante/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Subir el comprobante del pago de La Parrilla" })).toBeInTheDocument();
  });

  it("un pago anulado no se puede anular otra vez ni recibir comprobante", async () => {
    billing.getPaymentsPageService.mockResolvedValue(makePage([voided]));
    renderPage();
    await screen.findByText("Anulado");

    expect(screen.queryByRole("button", { name: /Anular el pago/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /comprobante/ })).not.toBeInTheDocument();
  });

  it("un pago de un proveedor no tiene ninguna acción", async () => {
    billing.getPaymentsPageService.mockResolvedValue(makePage([provider]));
    renderPage();
    const row = (await screen.findByText("Sin restaurante")).closest("tr") as HTMLElement;

    expect(within(row).queryAllByRole("button")).toHaveLength(0);
  });

  it("«Ver el comprobante» baja el archivo por el cliente autenticado", async () => {
    billing.getPaymentsPageService.mockResolvedValue(makePage([discounted]));
    billing.getReceiptService.mockResolvedValue({ blob: new Blob(["x"], { type: "application/pdf" }), contentType: "application/pdf" });
    Object.defineProperty(URL, "createObjectURL", { configurable: true, writable: true, value: vi.fn(() => "blob:http://localhost/r") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: vi.fn() });
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Ver el comprobante del pago de La Cantina" }));

    await waitFor(() => expect(billing.getReceiptService).toHaveBeenCalledWith("pay-discounted"));
    expect(await screen.findByTitle("Comprobante: transferencia.pdf")).toBeInTheDocument();
  });

  it("«Anular» abre el diálogo con la advertencia y pide el motivo", async () => {
    const ui = renderPage();

    await ui.click(await screen.findByRole("button", { name: "Anular el pago de La Parrilla" }));

    expect(await screen.findByRole("heading", { name: "Anular el pago" })).toBeInTheDocument();
    expect(screen.getByText(/Los administradores del restaurante leen este motivo/)).toBeInTheDocument();
  });
});

describe("PaymentsPage: filtros a parámetros de la consulta", () => {
  const pick = async (ui: ReturnType<typeof userEvent.setup>, name: string, option: string) => {
    await ui.click(screen.getByRole("combobox", { name }));
    await ui.click(await screen.findByRole("option", { name: option }));
  };

  it("origen, estado y método viajan con el valor del backend, no con la etiqueta", async () => {
    const ui = renderPage();
    await screen.findByText("juan@laparrilla.com");

    await pick(ui, "Origen", "Registrado a mano");
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, source: "MANUAL" }));
    await pick(ui, "Estado", "Anulado");
    await waitFor(() => expect(lastQuery()).toMatchObject({ status: "VOIDED" }));
    await pick(ui, "Método", "Efectivo");
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, source: "MANUAL", status: "VOIDED", method: "CASH" }));
  });

  it("restaurante: elige uno de la lista y viaja su id; la primera opción lo quita", async () => {
    const ui = renderPage();
    await screen.findByText("juan@laparrilla.com");

    await ui.click(screen.getByRole("combobox", { name: "Filtrar por restaurante" }));
    await ui.click(await screen.findByText("La Pizzería · La Plata"));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, establishmentId: 15 }));

    await ui.click(screen.getByRole("combobox", { name: "Filtrar por restaurante" }));
    await ui.click(await screen.findByText("Todos los restaurantes", { selector: "[cmdk-item] *, [cmdk-item]" }));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20 }));
  });

  it("dueño: elige uno buscando en el servidor y viaja su id; la X lo quita", async () => {
    const ui = renderPage();
    await screen.findByText("juan@laparrilla.com");

    await ui.click(screen.getByRole("combobox", { name: "Filtrar por dueño" }));
    await ui.click(await screen.findByText("Ana García (ana@example.com)"));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, ownerId: "owner-ana" }));

    await ui.click(screen.getByRole("button", { name: "Quitar el filtro de dueño" }));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20 }));
  });

  it("fechas: desde es el inicio de ese día y hasta es el inicio del día siguiente (el backend excluye `to`)", async () => {
    renderPage();
    await screen.findByText("juan@laparrilla.com");

    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-04" } });

    await waitFor(() => expect(lastQuery().to).toBeDefined());
    const { from, to } = lastQuery();
    expect(new Date(from)).toEqual(new Date(2026, 11, 1));
    expect(new Date(to)).toEqual(new Date(2026, 11, 5));
    expect(from).toMatch(/Z$/);
    expect(to).toMatch(/Z$/);
  });

  it("un rango al revés avisa en lugar de mostrar una lista vacía sin explicación", async () => {
    renderPage();
    await screen.findByText("juan@laparrilla.com");

    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-01" } });

    expect(await screen.findByText(/La fecha «Hasta» es anterior a «Desde»/)).toBeInTheDocument();
  });

  it("«Limpiar» deja todos los filtros vacíos y vuelve a la consulta de base", async () => {
    const ui = renderPage();
    await screen.findByText("juan@laparrilla.com");
    expect(screen.queryByRole("button", { name: "Limpiar" })).not.toBeInTheDocument();

    await pick(ui, "Método", "Efectivo");
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-01" } });
    await ui.click(await screen.findByRole("button", { name: "Limpiar" }));

    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20 }));
    expect(screen.getByLabelText("Desde")).toHaveValue("");
  });

  it("solo con una fecha puesta ya aparece «Limpiar» (un filtro de los hijos cuenta)", async () => {
    renderPage();
    await screen.findByText("juan@laparrilla.com");

    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-04" } });

    expect(await screen.findByRole("button", { name: "Limpiar" })).toBeInTheDocument();
  });
});

describe("PaymentsPage: paginación de base 0", () => {
  it("siguiente pide la página 1 y anterior vuelve a la 0", async () => {
    billing.getPaymentsPageService.mockResolvedValue(makePage([makePayment()], { totalElements: 45, totalPages: 3 }));
    const ui = renderPage();

    expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument();
    expect(screen.getByText("45 pagos en total")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();

    await ui.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 1, size: 20 }));
    expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Anterior" }));
    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20 }));
  });

  it("un filtro nuevo vuelve a la primera página", async () => {
    billing.getPaymentsPageService.mockResolvedValue(makePage([makePayment()], { totalElements: 45, totalPages: 3 }));
    const ui = renderPage();
    await ui.click(await screen.findByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect(lastQuery().page).toBe(1));

    await ui.click(screen.getByRole("combobox", { name: "Método" }));
    await ui.click(await screen.findByRole("option", { name: "Efectivo" }));

    await waitFor(() => expect(lastQuery()).toEqual({ page: 0, size: 20, method: "CASH" }));
  });
});

describe("PaymentsPage: vacío, cargando y error", () => {
  it("sin pagos ni filtros invita a registrar el primero", async () => {
    billing.getPaymentsPageService.mockResolvedValue(makePage([]));
    renderPage();

    expect(await screen.findByText("Sin pagos")).toBeInTheDocument();
    expect(screen.getByText("Todavía no se registró ningún pago.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar el primero" })).toBeInTheDocument();
    expect(screen.queryByText(/en total/)).not.toBeInTheDocument();
  });

  it("sin coincidencias con filtros no ofrece crear y lo dice distinto", async () => {
    const ui = renderPage();
    await screen.findByText("juan@laparrilla.com");
    billing.getPaymentsPageService.mockResolvedValue(makePage([]));

    await ui.click(screen.getByRole("combobox", { name: "Método" }));
    await ui.click(await screen.findByRole("option", { name: "Efectivo" }));

    expect(await screen.findByText("Sin coincidencias")).toBeInTheDocument();
    expect(screen.getByText("Ningún pago coincide con los filtros.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Registrar el primero" })).not.toBeInTheDocument();
  });

  it("un error de carga se dice y se puede reintentar", async () => {
    billing.getPaymentsPageService.mockRejectedValueOnce(makeAxiosError(500, "boom"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los pagos.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByText("juan@laparrilla.com")).toBeInTheDocument();
  });
});

describe("PaymentsPage: registrar un pago", () => {
  it("el botón abre el diálogo; con un restaurante filtrado, lo trae ya elegido", async () => {
    const ui = renderPage();
    await screen.findByText("juan@laparrilla.com");

    await ui.click(screen.getByRole("combobox", { name: "Filtrar por restaurante" }));
    await ui.click(await screen.findByText("La Pizzería · La Plata"));
    await waitFor(() => expect(lastQuery().establishmentId).toBe(15));
    await ui.click(screen.getAllByRole("button", { name: "Registrar pago" })[0]);

    expect(await screen.findByRole("heading", { name: "Registrar pago" })).toBeInTheDocument();
    await waitFor(() => expect(billing.getEstablishmentBillingService).toHaveBeenCalledWith(15));
  });
});
