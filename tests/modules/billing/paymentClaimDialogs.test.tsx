import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const billing = vi.hoisted(() => ({
  getEstablishmentBillingService: vi.fn(),
  confirmPaymentClaimService: vi.fn(),
  rejectPaymentClaimService: vi.fn(),
  getPaymentClaimReceiptService: vi.fn(),
  BILLING_PAGE_SIZE: 20,
  RECEIPT_UPLOAD_TIMEOUT_MS: 60_000,
}));
vi.mock("@/modules/billing/services/billingService", () => billing);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { ConfirmPaymentClaimDialog } from "@/modules/billing/components/ConfirmPaymentClaimDialog";
import { RejectPaymentClaimDialog } from "@/modules/billing/components/RejectPaymentClaimDialog";
import { dayNotAfterToday } from "@/modules/billing/utils/billingDates";
import { makeAxiosError, makeCodedAxiosError } from "../../helpers/rbac";
import { makeBilling, makeLockedBilling, makePayment, makePaymentClaim } from "../../helpers/billing";

const onOpenChange = vi.fn();

const wrap = (ui: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return userEvent.setup();
};

const claim = makePaymentClaim();
const submitConfirm = () => screen.getByRole("button", { name: "Confirmar pago" });
const planField = () => screen.getByLabelText("Plan") as HTMLSelectElement;
const amountField = () => screen.getByLabelText("Monto recibido (ARS)") as HTMLInputElement;
const ready = async () => {
  await waitFor(() => expect(planField()).not.toBeDisabled());
};

beforeEach(() => {
  vi.clearAllMocks();
  billing.getEstablishmentBillingService.mockResolvedValue(makeBilling());
  billing.confirmPaymentClaimService.mockResolvedValue({ claim: makePaymentClaim({ status: "CONFIRMED" }), payment: makePayment() });
  billing.rejectPaymentClaimService.mockResolvedValue(makePaymentClaim({ status: "REJECTED" }));
});

describe("ConfirmPaymentClaimDialog", () => {
  const open = (props: Partial<React.ComponentProps<typeof ConfirmPaymentClaimDialog>> = {}) =>
    wrap(<ConfirmPaymentClaimDialog claim={claim} open onOpenChange={onOpenChange} {...props} />);

  it("muestra lo que mandó el restaurante (dueño, nota, archivo) y avisa del email al dueño y de cómo rechazarlo", async () => {
    open();
    await ready();

    expect(screen.getByText("La Parrilla")).toBeInTheDocument();
    expect(screen.getByText("Juan Pérez (juan@laparrilla.com)")).toBeInTheDocument();
    expect(screen.getByText("Transferencia del Banco Nación, 1 mes del plan Pro")).toBeInTheDocument();
    expect(screen.getByText(/transferencia-diciembre\.pdf/)).toBeInTheDocument();
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("el dueño recibe un email con el detalle");
    expect(note).toHaveTextContent("si estaba bloqueado, se desbloquea");
    expect(note).toHaveTextContent("recházalo: el restaurante verá el motivo");
    // The restaurant is the receipt's: there is no picker to change it.
    expect(screen.queryByRole("combobox", { name: "Restaurante" })).not.toBeInTheDocument();
    expect(billing.getEstablishmentBillingService).toHaveBeenCalledWith(12);
  });

  it("sugiere plan y monto con la cotización del restaurante, y la fecha del pago es el día en que mandó el comprobante", async () => {
    open();
    await ready();

    expect(planField().value).toBe("PRO");
    expect(amountField().value).toBe("50000");
    expect((screen.getByLabelText("Fecha del pago") as HTMLInputElement).value).toBe(dayNotAfterToday(claim.submittedAt, new Date()));
    expect(screen.getByText(/Empieza en el día en que el restaurante mandó el comprobante/)).toBeInTheDocument();
    // The receipt is the claim's: nothing to upload.
    expect(screen.queryByLabelText(/Comprobante \(opcional\)/)).not.toBeInTheDocument();
  });

  it("confirma con el cuerpo de «Registrar pago» SIN establishmentId, avisa y cierra", async () => {
    const ui = open();
    await ready();

    await ui.type(screen.getByLabelText("Referencia (opcional)"), "OP-77");
    await ui.click(submitConfirm());

    await waitFor(() => expect(billing.confirmPaymentClaimService).toHaveBeenCalledTimes(1));
    const [claimId, body] = billing.confirmPaymentClaimService.mock.calls[0];
    expect(claimId).toBe(claim.id);
    expect(body).not.toHaveProperty("establishmentId");
    expect(body).toMatchObject({ planType: "PRO", months: 1, amount: 50000, currency: "ARS", method: "BANK_TRANSFER", reference: "OP-77" });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Pago confirmado: La Parrilla quedó cubierto y su dueño recibe un email con el detalle."));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("un doble envío confirma una sola vez", async () => {
    billing.confirmPaymentClaimService.mockReturnValue(new Promise(() => undefined));
    open();
    await ready();
    const form = submitConfirm().closest("form") as HTMLFormElement;

    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(billing.confirmPaymentClaimService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(submitConfirm()).toBeDisabled());
  });

  it("con un dato inválido no manda nada", async () => {
    const ui = open();
    await ready();

    await ui.clear(amountField());
    await ui.click(submitConfirm());

    expect(await screen.findByText("Escribe el monto que recibiste.")).toBeInTheDocument();
    expect(billing.confirmPaymentClaimService).not.toHaveBeenCalled();
  });

  it("ya confirmado o rechazado por otro (409 PAYMENT_CLAIM_NOT_PENDING): lo dice y deja de ofrecer confirmar", async () => {
    billing.confirmPaymentClaimService.mockRejectedValue(
      makeCodedAxiosError(409, "PAYMENT_CLAIM_NOT_PENDING", "Ese comprobante ya fue confirmado", { status: "CONFIRMED" })
    );
    const ui = open();
    await ready();

    await ui.click(submitConfirm());

    expect(await screen.findByRole("alert")).toHaveTextContent("Este comprobante ya estaba confirmado (quizás por otro administrador)");
    expect(submitConfirm()).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("un comprobante que el restaurante retiró (404) tampoco se puede confirmar", async () => {
    billing.confirmPaymentClaimService.mockRejectedValue(makeAxiosError(404, "Payment claim not found"));
    const ui = open();
    await ready();

    await ui.click(submitConfirm());

    expect(await screen.findByRole("alert")).toHaveTextContent("puede que el restaurante lo haya retirado");
    expect(submitConfirm()).toBeDisabled();
  });

  it("un 409 del registro (plan sin precio) deja el comprobante pendiente: el diálogo sigue abierto para corregir y reintentar", async () => {
    billing.confirmPaymentClaimService
      .mockRejectedValueOnce(makeCodedAxiosError(409, "PLAN_PRICE_NOT_CONFIGURED", "no price"))
      .mockResolvedValueOnce({ claim: makePaymentClaim({ status: "CONFIRMED" }), payment: makePayment() });
    const ui = open();
    await ready();

    await ui.click(submitConfirm());

    expect(await screen.findByRole("alert")).toHaveTextContent("no tiene precio mensual en pesos");
    expect(submitConfirm()).not.toBeDisabled();
    await ui.selectOptions(planField(), "BASIC");
    await ui.click(submitConfirm());

    await waitFor(() => expect(billing.confirmPaymentClaimService).toHaveBeenCalledTimes(2));
    expect(billing.confirmPaymentClaimService.mock.calls[1][1]).toMatchObject({ planType: "BASIC", amount: 20000 });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("un restaurante bloqueado se confirma con su último plan (el que cotizó el dueño), y el resumen lo muestra", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(makeLockedBilling({}, "PRO"));
    const ui = open();
    await ready();

    expect(screen.getByText("Bloqueado")).toBeInTheDocument();
    expect(screen.getByText("Último plan del local", { selector: "dt" }).nextElementSibling).toHaveTextContent("Pro");
    expect(planField().value).toBe("PRO");
    expect(amountField().value).toBe("50000");
    await ui.click(submitConfirm());

    await waitFor(() => expect(billing.confirmPaymentClaimService).toHaveBeenCalledTimes(1));
    expect(billing.confirmPaymentClaimService.mock.calls[0][1]).toMatchObject({ planType: "PRO", amount: 50000 });
  });

  it("bloqueado y sin último plan: no preselecciona ninguno, explica por qué y no deja confirmar hasta elegir", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(makeLockedBilling());
    const ui = open();
    await ready();

    expect(planField().value).toBe("");
    expect(screen.queryByText("Último plan del local")).not.toBeInTheDocument();
    expect(screen.getByText(/Elige el plan a propósito: este local está bloqueado/)).toBeInTheDocument();
    expect(submitConfirm()).toBeDisabled();

    await ui.selectOptions(planField(), "PRO");
    expect(submitConfirm()).not.toBeDisabled();
    await ui.click(submitConfirm());

    await waitFor(() => expect(billing.confirmPaymentClaimService).toHaveBeenCalledTimes(1));
    expect(billing.confirmPaymentClaimService.mock.calls[0][1]).toMatchObject({ planType: "PRO", amount: 50000 });
  });

  it("no bloqueado: sugiere el plan que tiene, sin «Último plan del local»", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ entitlement: { ...makeBilling().entitlement, state: "GRACE", planType: "BASIC" } })
    );
    open();
    await ready();

    expect(planField().value).toBe("BASIC");
    expect(amountField().value).toBe("20000");
    expect(screen.queryByText("Último plan del local")).not.toBeInTheDocument();
    expect(submitConfirm()).not.toBeDisabled();
  });

  it("con una cancelación pendiente, avisa lo mismo que «Registrar pago»", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ cancellation: { requestedAt: "2026-12-05T15:30:00.000Z", endsAt: "2027-01-04T15:00:00.000Z" } })
    );
    open();
    await ready();

    expect(screen.getByText(/Este local tiene una suscripción cancelada que termina el 4 de enero de 2027/)).toBeInTheDocument();
  });

  it("si lo mandó alguien que no es el dueño, dice quién", async () => {
    open({ claim: makePaymentClaim({ submittedByName: "Ana Gómez", submittedByEmail: "ana@laparrilla.com" }) });
    await ready();

    expect(screen.getByText(/, por Ana Gómez \(ana@laparrilla\.com\)/)).toBeInTheDocument();
  });

  it("«Ver comprobante» abre el archivo del comprobante encima, sin cerrar la confirmación", async () => {
    Object.defineProperty(URL, "createObjectURL", { configurable: true, writable: true, value: vi.fn(() => "blob:http://localhost/claim-1") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: vi.fn() });
    billing.getPaymentClaimReceiptService.mockResolvedValue({ blob: new Blob(["x"], { type: "image/png" }), contentType: "image/png" });
    const ui = open();
    await ready();

    await ui.click(screen.getByRole("button", { name: "Ver comprobante" }));

    const receipt = await screen.findByRole("dialog", { name: "Comprobante de la transferencia" });
    expect(await within(receipt).findByAltText("Comprobante: transferencia-diciembre.pdf")).toHaveAttribute("src", "blob:http://localhost/claim-1");
    expect(billing.getPaymentClaimReceiptService).toHaveBeenCalledWith(claim.id);
    expect(within(receipt).getByRole("link", { name: /Descargar/ })).toHaveAttribute("download", `comprobante-${claim.id}.png`);

    // Escape closes only the receipt: the confirmation is still there, with what was typed.
    await ui.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Comprobante de la transferencia" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Confirmar pago" })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("si el archivo ya no existe (404) lo dice en palabras de comprobante", async () => {
    billing.getPaymentClaimReceiptService.mockRejectedValue(makeAxiosError(404, "not found"));
    const ui = open();
    await ready();

    await ui.click(screen.getByRole("button", { name: "Ver comprobante" }));

    expect(await screen.findByText("Este comprobante ya no existe: puede que el restaurante lo haya retirado.")).toBeInTheDocument();
  });
});

describe("RejectPaymentClaimDialog", () => {
  const open = () => wrap(<RejectPaymentClaimDialog claim={claim} open onOpenChange={onOpenChange} />);
  const submitReject = () => screen.getByRole("button", { name: "Rechazar comprobante" });

  it("aclara que no registra nada, que el dueño ve el motivo en su pantalla y que no se le manda email", () => {
    open();

    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("No se registra ningún pago y el restaurante sigue como está");
    expect(note).toHaveTextContent("El dueño ve el motivo en su pantalla de pago (no se le manda un email)");
    expect(screen.getByText(/leen este motivo tal como lo escribas/)).toBeInTheDocument();
    expect(screen.getByText("Transferencia del Banco Nación, 1 mes del plan Pro")).toBeInTheDocument();
  });

  it("el motivo es obligatorio y admite hasta 500 caracteres, con contador", async () => {
    const ui = open();

    expect(screen.getByText("0/500")).toBeInTheDocument();
    expect(screen.getByLabelText("Motivo")).toHaveAttribute("maxLength", "500");
    await ui.click(submitReject());

    expect(await screen.findByText("El motivo es obligatorio.")).toBeInTheDocument();
    expect(billing.rejectPaymentClaimService).not.toHaveBeenCalled();
    await ui.type(screen.getByLabelText("Motivo"), "abc");
    expect(screen.getByText("3/500")).toBeInTheDocument();
  });

  it("rechaza con el motivo recortado, avisa y cierra", async () => {
    const ui = open();

    await ui.type(screen.getByLabelText("Motivo"), "  El monto no coincide con el del plan  ");
    await ui.click(submitReject());

    await waitFor(() => expect(billing.rejectPaymentClaimService).toHaveBeenCalledWith(claim.id, "El monto no coincide con el del plan"));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Comprobante de La Parrilla rechazado. El restaurante verá el motivo en su pantalla de pago.")
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("un doble envío rechaza una sola vez", async () => {
    billing.rejectPaymentClaimService.mockReturnValue(new Promise(() => undefined));
    const ui = open();
    await ui.type(screen.getByLabelText("Motivo"), "No coincide");
    const form = submitReject().closest("form") as HTMLFormElement;

    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(billing.rejectPaymentClaimService).toHaveBeenCalledTimes(1));
  });

  it("ya revisado por otro (409): lo dice dentro del diálogo y deja de ofrecer rechazar", async () => {
    billing.rejectPaymentClaimService.mockRejectedValue(makeCodedAxiosError(409, "PAYMENT_CLAIM_NOT_PENDING", "x", { status: "REJECTED" }));
    const ui = open();

    await ui.type(screen.getByLabelText("Motivo"), "No coincide");
    await ui.click(submitReject());

    expect(await screen.findByRole("alert")).toHaveTextContent("Este comprobante ya estaba rechazado");
    expect(submitReject()).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
