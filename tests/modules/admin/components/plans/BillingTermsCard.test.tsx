import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getBillingTermsService: vi.fn(),
  updateBillingTermsService: vi.fn(),
}));
vi.mock("@/modules/admin/services/platformSettingsService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { BillingTermsCard } from "@/modules/admin/components/plans/BillingTermsCard";
import { TERM_DISCOUNT_MESSAGES } from "@/modules/admin/validations/billingTermsValidation";
import { makeAxiosError } from "../../../../helpers/rbac";

const termsOf = (three: number, six: number, twelve: number) => ({
  terms: [
    { months: 1, discountPercent: 0 },
    { months: 3, discountPercent: three },
    { months: 6, discountPercent: six },
    { months: 12, discountPercent: twelve },
  ],
});

const renderCard = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BillingTermsCard />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

const field = (months: number) => screen.findByLabelText(`${months} meses (%)`);
const saveButton = () => screen.getByRole("button", { name: "Guardar descuentos" });

const replace = async (ui: ReturnType<typeof userEvent.setup>, months: number, text: string) => {
  const input = await field(months);
  await ui.clear(input);
  if (text) await ui.type(input, text);
};

beforeEach(() => {
  vi.clearAllMocks();
  service.getBillingTermsService.mockResolvedValue(termsOf(5, 10, 20));
  service.updateBillingTermsService.mockResolvedValue(termsOf(5, 15, 20));
});

describe("BillingTermsCard: lectura", () => {
  it("dibuja el título y el texto de ayuda", async () => {
    renderCard();

    expect(await screen.findByText("Descuentos por pagar varios meses")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Es el descuento sobre el precio mensual por pagar el período de una vez. 0 = ese período no se ofrece con descuento. Lo ven la página de precios y el monto a transferir de los restaurantes; los pagos ya registrados no cambian."
      )
    ).toBeInTheDocument();
  });

  it("muestra el descuento guardado de 3, 6 y 12 meses, y ninguno para el mensual", async () => {
    renderCard();

    expect(await field(3)).toHaveValue("5");
    expect(await field(6)).toHaveValue("10");
    expect(await field(12)).toHaveValue("20");
    expect(screen.queryByLabelText("1 meses (%)")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("1 mes (%)")).not.toBeInTheDocument();
  });

  it("debajo de cada campo da un ejemplo con el descuento escrito", async () => {
    renderCard();

    await field(6);
    expect(screen.getByText("Con 10 %, 6 meses de un plan de $ 39.000 salen $ 210.600.")).toBeInTheDocument();
    expect(screen.getByText("Con 5 %, 3 meses de un plan de $ 39.000 salen $ 111.150.")).toBeInTheDocument();
  });

  it("mientras carga, muestra un estado de carga y no los campos", () => {
    service.getBillingTermsService.mockReturnValue(new Promise(() => {}));
    renderCard();

    expect(screen.getByRole("status", { name: "Cargando los descuentos" })).toBeInTheDocument();
    expect(screen.queryByLabelText("6 meses (%)")).not.toBeInTheDocument();
  });

  it("si la carga falla muestra el error con Reintentar, y reintenta", async () => {
    service.getBillingTermsService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderCard();

    expect(await screen.findByText("No se pudieron cargar los descuentos.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await field(6)).toHaveValue("10");
  });
});

describe("BillingTermsCard: guardar", () => {
  it("Guardar está apagado hasta que se cambia algo", async () => {
    const ui = renderCard();

    await field(6);
    expect(saveButton()).toBeDisabled();

    await replace(ui, 6, "15");
    expect(saveButton()).toBeEnabled();
  });

  it("guarda los tres períodos con el porcentaje como entero y avisa que quedó guardado", async () => {
    const ui = renderCard();

    await replace(ui, 6, "15");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateBillingTermsService).toHaveBeenCalledTimes(1));
    expect(service.updateBillingTermsService).toHaveBeenCalledWith({
      terms: [
        { months: 3, discountPercent: 5 },
        { months: 6, discountPercent: 15 },
        { months: 12, discountPercent: 20 },
      ],
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Descuentos guardados"));
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("después de guardar el formulario es lo guardado: Guardar vuelve a apagarse", async () => {
    const ui = renderCard();

    await replace(ui, 6, "15");
    await ui.click(saveButton());

    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(await field(6)).toHaveValue("15");
  });

  it("0 es un valor válido: ese período no se ofrece con descuento", async () => {
    const ui = renderCard();

    await replace(ui, 12, "0");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateBillingTermsService).toHaveBeenCalledTimes(1));
    expect(service.updateBillingTermsService.mock.calls[0][0].terms[2]).toEqual({ months: 12, discountPercent: 0 });
  });

  it("acepta el tope: 90", async () => {
    const ui = renderCard();

    await replace(ui, 3, "90");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateBillingTermsService).toHaveBeenCalledTimes(1));
    expect(service.updateBillingTermsService.mock.calls[0][0].terms[0]).toEqual({ months: 3, discountPercent: 90 });
  });

  it("si el guardado falla no avisa éxito y deja lo escrito para corregirlo", async () => {
    service.updateBillingTermsService.mockRejectedValueOnce(makeAxiosError(400, "Discount percent cannot exceed 90"));
    const ui = renderCard();

    await replace(ui, 6, "15");
    await ui.click(saveButton());

    await waitFor(() => expect(service.updateBillingTermsService).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalled();
    expect(await field(6)).toHaveValue("15");
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });
});

describe("BillingTermsCard: validación", () => {
  it.each([
    ["91", TERM_DISCOUNT_MESSAGES.max],
    ["10.5", TERM_DISCOUNT_MESSAGES.format],
    ["-5", TERM_DISCOUNT_MESSAGES.format],
    ["diez", TERM_DISCOUNT_MESSAGES.format],
    ["", TERM_DISCOUNT_MESSAGES.required],
  ])("rechaza %j y no llama al backend", async (typed, message) => {
    const ui = renderCard();

    await replace(ui, 6, typed);
    await ui.click(saveButton());

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(service.updateBillingTermsService).not.toHaveBeenCalled();
  });

  it("un descuento inválido no muestra ejemplo", async () => {
    const ui = renderCard();

    await replace(ui, 6, "95");

    expect(screen.queryByText(/6 meses de un plan de/)).not.toBeInTheDocument();
  });
});
