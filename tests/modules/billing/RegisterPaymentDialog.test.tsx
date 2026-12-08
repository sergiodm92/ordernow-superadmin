import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const billing = vi.hoisted(() => ({
  getEstablishmentBillingService: vi.fn(),
  registerPaymentService: vi.fn(),
  uploadReceiptService: vi.fn(),
  getPaymentsPageService: vi.fn(),
  getGrantsPageService: vi.fn(),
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

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { RegisterPaymentDialog } from "@/modules/billing/components/RegisterPaymentDialog";
import { makeAxiosError, makeCodedAxiosError } from "../../helpers/rbac";
import { makeBilling, makeFreePlanBilling, makeLockedBilling, makePage, makePayment, makePaymentClaim, makeReceipt } from "../../helpers/billing";
import { makeOverview, makeOverviewOwner } from "../../helpers/establishments";

const onOpenChange = vi.fn();
const onReceiptUploadFailed = vi.fn();

const renderDialog = (props: Partial<React.ComponentProps<typeof RegisterPaymentDialog>> = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RegisterPaymentDialog open onOpenChange={onOpenChange} initialEstablishmentId={12} onReceiptUploadFailed={onReceiptUploadFailed} {...props} />
    </QueryClientProvider>
  );
  return userEvent.setup({ applyAccept: false });
};

const amountField = () => screen.getByLabelText("Monto recibido (ARS)") as HTMLInputElement;
const monthsField = () => screen.getByLabelText("Meses que paga") as HTMLInputElement;
const planField = () => screen.getByLabelText("Plan") as HTMLSelectElement;
const submit = () => screen.getByRole("button", { name: "Registrar pago" });
const ready = async () => {
  await waitFor(() => expect(planField()).not.toBeDisabled());
};
const lastBody = () => billing.registerPaymentService.mock.calls.at(-1)?.[0];

const pdf = () => new File(["%PDF-1.4"], "transferencia.pdf", { type: "application/pdf" });

beforeEach(() => {
  vi.clearAllMocks();
  billing.getEstablishmentBillingService.mockResolvedValue(makeBilling());
  billing.getPaymentClaimsPageService.mockResolvedValue(makePage([]));
  billing.registerPaymentService.mockResolvedValue(makePayment());
  billing.uploadReceiptService.mockResolvedValue(makePayment({ receipt: makeReceipt() }));
  establishments.getEstablishmentsOverviewService.mockResolvedValue([
    makeOverview({ id: 12, name: "La Parrilla" }),
    makeOverview({ id: 15, name: "La Pizzería", owner: makeOverviewOwner({ id: "owner-2", email: "ana@pizzeria.com" }) }),
  ]);
});

describe("RegisterPaymentDialog: un restaurante con la suscripción cancelada", () => {
  it("avisa que un pago que cubra después del día en que termina anula la cancelación", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ cancellation: { requestedAt: "2026-12-05T15:30:00.000Z", endsAt: "2027-01-04T15:00:00.000Z" } })
    );
    renderDialog();
    await ready();

    expect(
      screen.getByText(
        "Este local tiene una suscripción cancelada que termina el 4 de enero de 2027. Si registrás un pago o una bonificación que cubra después de esa fecha, la cancelación se anula."
      )
    ).toBeInTheDocument();
  });

  it("no dice nada de una cancelación cuando el restaurante no tiene una", async () => {
    renderDialog();
    await ready();

    expect(screen.queryByText(/suscripción cancelada/)).not.toBeInTheDocument();
  });
});

describe("RegisterPaymentDialog: un local con un comprobante pendiente", () => {
  it("avisa que lo confirme desde Comprobantes para no duplicar el pago, con el enlace a la bandeja del local, sin bloquear", async () => {
    billing.getPaymentClaimsPageService.mockResolvedValue(makePage([makePaymentClaim()]));
    const ui = renderDialog();
    await ready();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Este local tiene un comprobante pendiente de revisión: confirmalo desde Comprobantes para no duplicar el pago."
    );
    expect(within(alert).getByRole("link", { name: "Ir a Comprobantes" })).toHaveAttribute("href", "/dashboard/payment-claims?restaurante=12");
    expect(billing.getPaymentClaimsPageService).toHaveBeenCalledWith({ page: 0, size: 1, status: "PENDING", establishmentId: 12 }, { silent: true });

    // Not blocked: the payment can still be registered.
    expect(submit()).not.toBeDisabled();
    await ui.click(submit());
    await waitFor(() => expect(billing.registerPaymentService).toHaveBeenCalledTimes(1));
  });

  it("no avisa sin comprobante pendiente", async () => {
    renderDialog();
    await ready();
    await waitFor(() => expect(billing.getPaymentClaimsPageService).toHaveBeenCalled());
    expect(screen.queryByText(/comprobante pendiente de revisión/)).not.toBeInTheDocument();
  });

  it("un 404 de la bandeja tampoco dice nada", async () => {
    billing.getPaymentClaimsPageService.mockRejectedValue(makeAxiosError(404, "Cannot GET"));
    renderDialog();
    await ready();
    await waitFor(() => expect(billing.getPaymentClaimsPageService).toHaveBeenCalled());
    expect(screen.queryByText(/comprobante pendiente de revisión/)).not.toBeInTheDocument();
  });

  it("sin restaurante elegido no pregunta nada", async () => {
    renderDialog({ initialEstablishmentId: null });

    await screen.findByRole("heading", { name: "Registrar pago" });
    expect(billing.getPaymentClaimsPageService).not.toHaveBeenCalled();
  });
});

describe("RegisterPaymentDialog: la cotización llena el monto", () => {
  it("con el restaurante ya elegido, el plan es el que tiene y el monto es el precio de lista por los meses", async () => {
    const ui = renderDialog();
    await ready();

    expect(billing.getEstablishmentBillingService).toHaveBeenCalledWith(12);
    expect(planField().value).toBe("PRO");
    expect(amountField().value).toBe("50000");
    expect(screen.getByText(/Cotización:/)).toHaveTextContent("$ 50.000,00");

    await ui.clear(monthsField());
    await ui.type(monthsField(), "3");

    expect(amountField().value).toBe("150000");
  });

  it("cambiar de plan recalcula el monto mientras no se escribió uno", async () => {
    const ui = renderDialog();
    await ready();

    await ui.selectOptions(planField(), "BASIC");

    expect(amountField().value).toBe("20000");
  });

  it("con una bonificación de descuento vigente, el monto lleva el porcentaje y la cotización lo dice", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({
        quote: { ...makeBilling().quote, discount: { discountPercent: 50, discountSource: "GRANT", grantId: "g1" } },
      })
    );
    const ui = renderDialog();
    await ready();
    await ui.clear(monthsField());
    await ui.type(monthsField(), "6");

    expect(amountField().value).toBe("150000");
    expect(screen.getByText(/Cotización:/)).toHaveTextContent("menos 50 % de la bonificación vigente");
    expect(screen.getByText(/Cotización:/)).toHaveTextContent("$ 300.000,00 de lista por 6 meses");
  });

  it("un plan sin precio avisa, no se puede registrar y el botón queda apagado", async () => {
    const ui = renderDialog();
    await ready();

    await ui.selectOptions(planField(), "ENTERPRISE");

    expect(screen.getByRole("alert")).toHaveTextContent("Enterprise todavía no tiene precio mensual");
    expect(submit()).toBeDisabled();
  });

  it("muestra de qué día a qué día cubre, como estimación", async () => {
    const ui = renderDialog();
    await ready();
    await ui.clear(monthsField());
    await ui.type(monthsField(), "3");

    const coverage = screen.getByText(/Cubre del/);
    // nextPeriodStart is 2027-03-05T03:00Z, three months later.
    expect(coverage).toHaveTextContent(/Cubre del \d+ de \w+ de 2027 al \d+ de \w+ de 2027/);
    expect(coverage.parentElement).toHaveTextContent("el servidor decide las fechas");
  });
});

describe("RegisterPaymentDialog: avisa cuando el monto no es la cotización", () => {
  it("al escribir otro monto advierte, dice que se registra lo escrito y ofrece volver a la cotización", async () => {
    const ui = renderDialog();
    await ready();

    expect(screen.queryByText(/no coincide con la cotización/)).not.toBeInTheDocument();
    await ui.clear(amountField());
    await ui.type(amountField(), "45000");

    expect(screen.getByText(/no coincide con la cotización/)).toHaveTextContent("$ 45.000,00");
    expect(screen.getByText(/Se registra exactamente lo que escribas/)).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Usar la cotización" }));

    expect(amountField().value).toBe("50000");
    expect(screen.queryByText(/no coincide con la cotización/)).not.toBeInTheDocument();
  });

  it("registra el monto escrito aunque no coincida (el servidor no lo rechaza)", async () => {
    const ui = renderDialog();
    await ready();
    await ui.clear(amountField());
    await ui.type(amountField(), "45000,50");

    await ui.click(submit());

    await waitFor(() => expect(billing.registerPaymentService).toHaveBeenCalledTimes(1));
    expect(lastBody().amount).toBe(45000.5);
  });
});

describe("RegisterPaymentDialog: registrar", () => {
  it("manda solo los campos del DTO, avisa y cierra", async () => {
    const ui = renderDialog();
    await ready();
    await ui.clear(monthsField());
    await ui.type(monthsField(), "3");

    await ui.click(submit());

    await waitFor(() => expect(billing.registerPaymentService).toHaveBeenCalledTimes(1));
    const body = lastBody();
    expect(Object.keys(body).sort()).toEqual(["amount", "currency", "establishmentId", "method", "months", "paidAt", "planType"]);
    expect(body).toMatchObject({ establishmentId: 12, planType: "PRO", months: 3, amount: 150000, currency: "ARS", method: "BANK_TRANSFER" });
    expect(body.paidAt).toMatch(/Z$/);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Pago registrado"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(billing.uploadReceiptService).not.toHaveBeenCalled();
  });

  it("referencia y notas van recortadas cuando se escriben, y las notas dicen que el restaurante NO las ve", async () => {
    const ui = renderDialog();
    await ready();
    expect(screen.getByText(/el restaurante NO las ve/)).toBeInTheDocument();

    await ui.type(screen.getByLabelText("Referencia (opcional)"), " OP-77 ");
    await ui.type(screen.getByLabelText("Notas internas (opcional)"), "llegó por la tarde");
    await ui.selectOptions(screen.getByLabelText("Cómo llegó el dinero"), "CASH");
    await ui.click(submit());

    await waitFor(() => expect(billing.registerPaymentService).toHaveBeenCalled());
    expect(lastBody()).toMatchObject({ reference: "OP-77", notes: "llegó por la tarde", method: "CASH" });
  });

  it("sin monto no manda nada y marca el campo", async () => {
    const ui = renderDialog({ initialEstablishmentId: null });

    await ui.click(submit());

    expect(await screen.findByText("Elige el restaurante que pagó.")).toBeInTheDocument();
    expect(billing.registerPaymentService).not.toHaveBeenCalled();
  });

  it("un monto con separador de miles se rechaza con la explicación", async () => {
    const ui = renderDialog();
    await ready();
    await ui.clear(amountField());
    await ui.type(amountField(), "126.000");

    await ui.click(submit());

    expect(await screen.findByText(/sin separador de miles/)).toBeInTheDocument();
    expect(billing.registerPaymentService).not.toHaveBeenCalled();
  });

  it("sin restaurante elegido, lo elige de la lista y pide su cotización", async () => {
    const ui = renderDialog({ initialEstablishmentId: null });
    expect(billing.getEstablishmentBillingService).not.toHaveBeenCalled();

    await ui.click(screen.getByRole("combobox", { name: "Restaurante" }));
    await ui.click(await screen.findByText("La Pizzería · La Plata"));

    await waitFor(() => expect(billing.getEstablishmentBillingService).toHaveBeenCalledWith(15));
  });

  it("explica que registrar dos veces duplica el pago", async () => {
    renderDialog();
    expect(screen.getByText(/Registrar dos veces el mismo pago lo duplica/)).toBeInTheDocument();
  });

  it("avisa que el dueño recibe un email con el detalle, que dos registros son dos emails y que un monto mal escrito también le llega", () => {
    renderDialog();

    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("el dueño recibe un email con el detalle (monto, plan, período, referencia)");
    expect(note).toHaveTextContent("Registrarlo dos veces le manda dos");
    expect(note).toHaveTextContent("un monto mal escrito también le llega");
    expect(note).toHaveTextContent("anular no le manda otro email");
  });

  it("la referencia avisa que el dueño la lee en el email, y las notas siguen siendo solo internas", () => {
    renderDialog();

    expect(screen.getByText(/el dueño la lee en el email que le avisa del pago/)).toBeInTheDocument();
    expect(screen.getByText(/el restaurante NO las ve/)).toBeInTheDocument();
  });

  it("mientras se envía el botón queda apagado y un segundo envío no registra el pago otra vez", async () => {
    let finish: (payment: ReturnType<typeof makePayment>) => void = () => undefined;
    billing.registerPaymentService.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const ui = renderDialog();
    await ready();

    await ui.click(submit());

    await waitFor(() => expect(submit()).toBeDisabled());
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    await ui.click(submit());
    // Enter in a field (or a click that slips through) submits the form too: it must not register again.
    fireEvent.submit(submit().closest("form") as HTMLFormElement);
    expect(billing.registerPaymentService).toHaveBeenCalledTimes(1);

    finish(makePayment());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(billing.registerPaymentService).toHaveBeenCalledTimes(1);
  });

  it("si el registro falla el botón vuelve a quedar disponible para reintentar", async () => {
    billing.registerPaymentService.mockRejectedValueOnce(makeAxiosError(500, "boom"));
    const ui = renderDialog();
    await ready();

    await ui.click(submit());

    await waitFor(() => expect(submit()).toBeEnabled());
    billing.registerPaymentService.mockResolvedValue(makePayment());
    await ui.click(submit());
    await waitFor(() => expect(billing.registerPaymentService).toHaveBeenCalledTimes(2));
  });
});

describe("RegisterPaymentDialog: rechazos del backend en español", () => {
  it("un proveedor cobra al dueño: lo explica dentro del diálogo, que queda abierto con lo escrito", async () => {
    billing.registerPaymentService.mockRejectedValue(
      makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "The restaurant is billed by STRIPE", {
        establishmentName: "La Parrilla",
        paymentProvider: "STRIPE",
      })
    );
    const ui = renderDialog();
    await ready();

    await ui.click(submit());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("«La Parrilla»");
    expect(alert).toHaveTextContent("Stripe");
    expect(alert).not.toHaveTextContent("The restaurant");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(amountField().value).toBe("50000");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("un 409 de plan sin precio también", async () => {
    billing.registerPaymentService.mockRejectedValue(makeCodedAxiosError(409, "PLAN_PRICE_NOT_CONFIGURED", "no price"));
    const ui = renderDialog();
    await ready();

    await ui.click(submit());

    expect(await screen.findByRole("alert")).toHaveTextContent("no tiene precio mensual en pesos");
  });

  it("un error sin redacción propia no muestra aviso dentro del diálogo (lo mostró el interceptor)", async () => {
    billing.registerPaymentService.mockRejectedValue(makeAxiosError(400, "months must not be greater than 12"));
    const ui = renderDialog();
    await ready();

    await ui.click(submit());

    await waitFor(() => expect(billing.registerPaymentService).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("avisa de antemano si lo cubre la suscripción del dueño: si la cobra un proveedor se rechaza, si es un plan asignado no", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ entitlement: { ...makeBilling().entitlement, source: "SUBSCRIPTION", state: "ACTIVE" } })
    );
    renderDialog();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Si la cobra un proveedor (Stripe o Mercado Pago) y sigue en vigencia, el servidor va a rechazar el pago");
    expect(alert).toHaveTextContent("Si es un plan que asignó OrderNow, el pago se registra igual.");
  });

  it("una suscripción cancelada que sigue pagada (ENDING) no avisa: el servidor la deja reemplazar", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(
      makeBilling({ entitlement: { ...makeBilling().entitlement, source: "SUBSCRIPTION", state: "ENDING" } })
    );
    renderDialog();
    await ready();

    expect(screen.queryByText(/Si la cobra un proveedor/)).not.toBeInTheDocument();
  });
});

describe("RegisterPaymentDialog: comprobante", () => {
  it("sube el comprobante justo después de crear el pago, con el id del pago", async () => {
    const ui = renderDialog();
    await ready();
    await ui.upload(screen.getByLabelText("Comprobante (opcional)"), pdf());

    await ui.click(submit());

    await waitFor(() => expect(billing.uploadReceiptService).toHaveBeenCalledTimes(1));
    const [paymentId, file, options] = billing.uploadReceiptService.mock.calls[0];
    expect(paymentId).toBe(makePayment().id);
    expect(file.name).toBe("transferencia.pdf");
    // The dialog tells a failed upload itself: the interceptor must stay quiet or the admin gets two toasts.
    expect(options).toEqual({ silent: true });
    // The payment was created before the receipt went up.
    expect(billing.registerPaymentService.mock.invocationCallOrder[0]).toBeLessThan(billing.uploadReceiptService.mock.invocationCallOrder[0]);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Pago registrado con su comprobante"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("si el comprobante falla DESPUÉS de crear el pago, el pago queda, el diálogo cierra y se ofrece reintentar desde la fila", async () => {
    billing.uploadReceiptService.mockRejectedValue(makeCodedAxiosError(400, "INVALID_FILE", "not a pdf"));
    const ui = renderDialog();
    await ready();
    await ui.upload(screen.getByLabelText("Comprobante (opcional)"), pdf());

    await ui.click(submit());

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    const [message, options] = toast.error.mock.calls[0];
    expect(message).toContain("El pago quedó registrado, pero el comprobante no se pudo subir");
    expect(message).toContain("PDF, JPEG, PNG o WebP");
    expect(message).toContain("desde la fila del pago");
    expect(toast.success).not.toHaveBeenCalled();
    // The payment is kept: it was registered once and the dialog closes (no second registration on a retry).
    expect(billing.registerPaymentService).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // The toast's action opens the upload dialog of THAT payment.
    expect(options.action.label).toBe("Subir de nuevo");
    options.action.onClick();
    expect(onReceiptUploadFailed).toHaveBeenCalledWith(expect.objectContaining({ id: makePayment().id }));
  });

  it("un fallo de red del comprobante igual conserva el pago y lo dice", async () => {
    billing.uploadReceiptService.mockRejectedValue(new Error("Network Error"));
    const ui = renderDialog();
    await ready();
    await ui.upload(screen.getByLabelText("Comprobante (opcional)"), pdf());

    await ui.click(submit());

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0][0]).toMatch(/^El pago quedó registrado, pero el comprobante no se pudo subir\./);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("un archivo que no puede ser comprobante se rechaza al elegirlo y no se sube", async () => {
    const ui = renderDialog();
    await ready();

    await ui.upload(screen.getByLabelText("Comprobante (opcional)"), new File(["GIF89a"], "animado.gif", { type: "image/gif" }));

    expect(await screen.findByText("El comprobante tiene que ser un PDF, JPEG, PNG o WebP.")).toBeInTheDocument();
    await ui.click(submit());
    await waitFor(() => expect(billing.registerPaymentService).toHaveBeenCalled());
    expect(billing.uploadReceiptService).not.toHaveBeenCalled();
  });
});

describe("RegisterPaymentDialog: restaurante bloqueado", () => {
  it("sugiere el último plan del local (el que le cotiza su pantalla de bloqueo), no el más barato", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(makeLockedBilling({}, "PRO"));
    renderDialog();
    await ready();

    expect(planField().value).toBe("PRO");
    expect(amountField().value).toBe("50000");
    expect(submit()).not.toBeDisabled();
  });

  it("sin último plan no sugiere ninguno: el botón queda apagado hasta elegirlo, y lo explica", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(makeLockedBilling());
    const ui = renderDialog();
    await ready();

    expect(planField().value).toBe("");
    expect(amountField().value).toBe("");
    const options = within(planField()).getAllByRole("option").map((option) => option.textContent);
    expect(options).toEqual(["Elige el plan", "Basic · $ 20.000,00 por mes", "Pro · $ 50.000,00 por mes", "Enterprise · sin precio"]);
    expect(screen.getByText(/Elige el plan a propósito: este local está bloqueado/)).toBeInTheDocument();
    expect(submit()).toBeDisabled();

    await ui.selectOptions(planField(), "BASIC");

    expect(amountField().value).toBe("20000");
    expect(submit()).not.toBeDisabled();
    expect(screen.queryByText(/Elige el plan a propósito/)).not.toBeInTheDocument();
  });

  it("un local que no está bloqueado sigue sugiriendo el plan que tiene", async () => {
    renderDialog();
    await ready();

    expect(planField().value).toBe("PRO");
    expect(screen.queryByText(/Elige el plan a propósito/)).not.toBeInTheDocument();
  });
});

describe("RegisterPaymentDialog: restaurante en el plan Free", () => {
  it("does not suggest the cheapest plan: nothing is picked, the button stays off until the admin chooses, and it says why", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(makeFreePlanBilling());
    const ui = renderDialog();
    await ready();

    expect(planField().value).toBe("");
    expect(amountField().value).toBe("");
    expect(screen.getByText(/Elige el plan a propósito: este local está en el plan Free/)).toBeInTheDocument();
    expect(screen.queryByText(/este local está bloqueado/)).not.toBeInTheDocument();
    expect(submit()).toBeDisabled();

    await ui.selectOptions(planField(), "PRO");

    expect(amountField().value).toBe("50000");
    expect(submit()).not.toBeDisabled();
    expect(screen.queryByText(/Elige el plan a propósito/)).not.toBeInTheDocument();
  });
});
