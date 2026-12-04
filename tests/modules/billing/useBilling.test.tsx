import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import type { ReactNode } from "react";

const billing = vi.hoisted(() => ({
  getPaymentsPageService: vi.fn(),
  getGrantsPageService: vi.fn(),
  getEstablishmentBillingService: vi.fn(),
  getReceiptService: vi.fn(),
  registerPaymentService: vi.fn(),
  uploadReceiptService: vi.fn(),
  voidPaymentService: vi.fn(),
  createGrantsService: vi.fn(),
  revokeGrantService: vi.fn(),
}));
vi.mock("@/modules/billing/services/billingService", () => billing);

import {
  BILLING_QUERY_KEY,
  useCreateGrants,
  useEstablishmentBilling,
  usePaymentsPage,
  useReceipt,
  useRegisterPayment,
  useRevokeGrant,
  useUploadReceipt,
  useVoidPayment,
} from "@/modules/billing/hooks/useBilling";
import { makeAxiosError, makeCodedAxiosError } from "../../helpers/rbac";
import { makeBilling, makePage, makePayment } from "../../helpers/billing";

const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, invalidate, wrapper };
};

beforeEach(() => {
  vi.clearAllMocks();
});

// Every write, with the call that runs it and the service it goes through.
const MUTATIONS = [
  { name: "registrar un pago", use: useRegisterPayment, service: billing.registerPaymentService, run: (m: ReturnType<typeof useRegisterPayment>) => m.mutateAsync({} as never) },
  {
    name: "subir un comprobante",
    use: useUploadReceipt,
    service: billing.uploadReceiptService,
    run: (m: ReturnType<typeof useUploadReceipt>) => m.mutateAsync({ paymentId: "p1", file: new File(["x"], "a.pdf") }),
  },
  {
    name: "anular un pago",
    use: useVoidPayment,
    service: billing.voidPaymentService,
    run: (m: ReturnType<typeof useVoidPayment>) => m.mutateAsync({ paymentId: "p1", reason: "Duplicado" }),
  },
  { name: "crear bonificaciones", use: useCreateGrants, service: billing.createGrantsService, run: (m: ReturnType<typeof useCreateGrants>) => m.mutateAsync({} as never) },
  {
    name: "revocar una bonificación",
    use: useRevokeGrant,
    service: billing.revokeGrantService,
    run: (m: ReturnType<typeof useRevokeGrant>) => m.mutateAsync({ grantId: "g1", reason: "Error" }),
  },
] as const;

describe.each(MUTATIONS)("$name", ({ use, service, run }) => {
  it("refresca todas las listas de facturación cuando sale bien", async () => {
    service.mockResolvedValue(makePayment());
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => use(), { wrapper });

    await act(async () => {
      await run(result.current as never);
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: [BILLING_QUERY_KEY] });
  });

  it("refresca también cuando falla: un 409 quiere decir que la pantalla mostraba una fila que ya no es cierta", async () => {
    service.mockRejectedValue(makeCodedAxiosError(409, "SUBSCRIPTION_PAYMENT_ALREADY_VOIDED", "already voided"));
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => use(), { wrapper });

    await act(async () => {
      await expect(run(result.current as never)).rejects.toBeTruthy();
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: [BILLING_QUERY_KEY] });
  });
});

describe("una escritura que falla deja las filas al día", () => {
  it("la lista de pagos que estaba en pantalla vuelve a pedirse tras un 409 al anular", async () => {
    billing.getPaymentsPageService.mockResolvedValueOnce(makePage([makePayment({ status: "COMPLETED" })]));
    billing.voidPaymentService.mockRejectedValue(makeCodedAxiosError(409, "SUBSCRIPTION_PAYMENT_ALREADY_VOIDED", "already voided"));
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ list: usePaymentsPage({ page: 0, size: 20 }), voiding: useVoidPayment() }), { wrapper });
    await waitFor(() => expect(result.current.list.data?.content[0].status).toBe("COMPLETED"));
    billing.getPaymentsPageService.mockResolvedValue(makePage([makePayment({ status: "VOIDED" })]));

    await act(async () => {
      await expect(result.current.voiding.mutateAsync({ paymentId: "p1", reason: "Duplicado" })).rejects.toBeTruthy();
    });

    await waitFor(() => expect(result.current.list.data?.content[0].status).toBe("VOIDED"));
    expect(billing.getPaymentsPageService).toHaveBeenCalledTimes(2);
  });

  it("un error de red al escribir también refresca (no se sabe si el servidor llegó a guardar)", async () => {
    billing.registerPaymentService.mockRejectedValue(makeAxiosError(500, "boom"));
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useRegisterPayment(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({} as never)).rejects.toBeTruthy();
    });

    expect(invalidate).toHaveBeenCalledTimes(1);
  });
});

describe("useEstablishmentBilling", () => {
  it("no pide nada sin restaurante o mientras está apagado", () => {
    const { wrapper } = setup();
    renderHook(() => useEstablishmentBilling(null), { wrapper });
    renderHook(() => useEstablishmentBilling(12, false), { wrapper });

    expect(billing.getEstablishmentBillingService).not.toHaveBeenCalled();
  });

  it("pide la facturación del restaurante", async () => {
    billing.getEstablishmentBillingService.mockResolvedValue(makeBilling());
    const { wrapper } = setup();
    const { result } = renderHook(() => useEstablishmentBilling(12), { wrapper });

    await waitFor(() => expect(result.current.data?.establishmentId).toBe(12));
    expect(billing.getEstablishmentBillingService).toHaveBeenCalledWith(12);
  });
});

describe("useReceipt", () => {
  const file = { blob: new Blob(["x"], { type: "application/pdf" }), contentType: "application/pdf" };

  it("no pide nada sin pago", () => {
    const { wrapper } = setup();
    renderHook(() => useReceipt(null), { wrapper });

    expect(billing.getReceiptService).not.toHaveBeenCalled();
  });

  it("no vuelve a bajar el archivo cuando la ventana recupera el foco mientras se está viendo", async () => {
    billing.getReceiptService.mockResolvedValue(file);
    const { wrapper } = setup();
    const { result } = renderHook(() => useReceipt("pay-1"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    expect(billing.getReceiptService).toHaveBeenCalledTimes(1);
  });

  it("no se guarda cuando nadie lo mira: al volver a abrirlo se baja otra vez", async () => {
    billing.getReceiptService.mockResolvedValue(file);
    const { client, wrapper } = setup();
    const first = renderHook(() => useReceipt("pay-1"), { wrapper });
    await waitFor(() => expect(first.result.current.data).toBeDefined());

    first.unmount();
    await waitFor(() => expect(client.getQueryCache().findAll({ queryKey: [BILLING_QUERY_KEY, "receipt", "pay-1"] })).toHaveLength(0));
    const second = renderHook(() => useReceipt("pay-1"), { wrapper });
    await waitFor(() => expect(second.result.current.data).toBeDefined());

    expect(billing.getReceiptService).toHaveBeenCalledTimes(2);
  });
});
