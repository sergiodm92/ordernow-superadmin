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
  getPaymentClaimsPageService: vi.fn(),
  getPendingPaymentClaimsCountService: vi.fn(),
  getPaymentClaimReceiptService: vi.fn(),
  confirmPaymentClaimService: vi.fn(),
  rejectPaymentClaimService: vi.fn(),
}));
vi.mock("@/modules/billing/services/billingService", () => billing);

import {
  BILLING_QUERY_KEY,
  PENDING_CLAIMS_POLL_MS,
  useConfirmPaymentClaim,
  useCreateGrants,
  useEstablishmentBilling,
  useEstablishmentPendingClaim,
  usePaymentClaimsPage,
  usePaymentsPage,
  usePendingPaymentClaimsCount,
  useRejectPaymentClaim,
  useReceipt,
  useRegisterPayment,
  useRevokeGrant,
  useUploadReceipt,
  useVoidPayment,
} from "@/modules/billing/hooks/useBilling";
import { makeAxiosError, makeCodedAxiosError } from "../../helpers/rbac";
import { makeBilling, makePage, makePayment, makePaymentClaim } from "../../helpers/billing";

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
  {
    name: "confirmar un comprobante",
    use: useConfirmPaymentClaim,
    service: billing.confirmPaymentClaimService,
    run: (m: ReturnType<typeof useConfirmPaymentClaim>) => m.mutateAsync({ claimId: "c1", body: {} as never }),
  },
  {
    name: "rechazar un comprobante",
    use: useRejectPaymentClaim,
    service: billing.rejectPaymentClaimService,
    run: (m: ReturnType<typeof useRejectPaymentClaim>) => m.mutateAsync({ claimId: "c1", reason: "No coincide" }),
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

describe("comprobantes: la bandeja y su contador", () => {
  it("confirmar refresca la bandeja, el contador y la facturación del restaurante (todo cuelga de la misma clave)", async () => {
    billing.getPaymentClaimsPageService.mockResolvedValue(makePage([makePaymentClaim()]));
    billing.getPendingPaymentClaimsCountService.mockResolvedValue(1);
    billing.getEstablishmentBillingService.mockResolvedValue(makeBilling());
    billing.confirmPaymentClaimService.mockResolvedValue({ claim: makePaymentClaim({ status: "CONFIRMED" }), payment: makePayment() });
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({
        list: usePaymentClaimsPage({ page: 0, size: 20, status: "PENDING" }),
        count: usePendingPaymentClaimsCount(),
        billing: useEstablishmentBilling(12),
        confirm: useConfirmPaymentClaim(),
      }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.count.data).toBe(1));
    await waitFor(() => expect(result.current.billing.data).toBeDefined());
    billing.getPaymentClaimsPageService.mockResolvedValue(makePage([]));
    billing.getPendingPaymentClaimsCountService.mockResolvedValue(0);

    await act(async () => {
      await result.current.confirm.mutateAsync({ claimId: "c1", body: {} as never });
    });

    await waitFor(() => expect(result.current.count.data).toBe(0));
    await waitFor(() => expect(result.current.list.data?.content).toEqual([]));
    expect(billing.getEstablishmentBillingService).toHaveBeenCalledTimes(2);
  });

  it("el contador se vuelve a pedir cada minuto y al recuperar el foco", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      billing.getPendingPaymentClaimsCountService.mockResolvedValue(2);
      const { wrapper } = setup();
      const { result } = renderHook(() => usePendingPaymentClaimsCount(), { wrapper });
      await waitFor(() => expect(result.current.data).toBe(2));
      expect(billing.getPendingPaymentClaimsCountService).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(PENDING_CLAIMS_POLL_MS);
      });
      await waitFor(() => expect(billing.getPendingPaymentClaimsCountService).toHaveBeenCalledTimes(2));

      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });
      await waitFor(() => expect(billing.getPendingPaymentClaimsCountService).toHaveBeenCalledTimes(3));
    } finally {
      focusManager.setFocused(undefined);
      vi.useRealTimers();
    }
  });

  it("un backend sin la ruta (404) no rompe: no hay número y deja de preguntar, ni con el tiempo ni con el foco", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      billing.getPendingPaymentClaimsCountService.mockRejectedValue(makeAxiosError(404, "Cannot GET"));
      const { wrapper } = setup();
      const { result } = renderHook(() => usePendingPaymentClaimsCount(), { wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.data).toBeUndefined();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(PENDING_CLAIMS_POLL_MS * 3);
      });
      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });

      expect(billing.getPendingPaymentClaimsCountService).toHaveBeenCalledTimes(1);
    } finally {
      focusManager.setFocused(undefined);
      vi.useRealTimers();
    }
  });

  it("un error pasajero (500) sigue preguntando al minuto", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      billing.getPendingPaymentClaimsCountService.mockRejectedValueOnce(makeAxiosError(500, "boom")).mockResolvedValue(4);
      const { wrapper } = setup();
      const { result } = renderHook(() => usePendingPaymentClaimsCount(), { wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(PENDING_CLAIMS_POLL_MS);
      });

      await waitFor(() => expect(result.current.data).toBe(4));
    } finally {
      vi.useRealTimers();
    }
  });

  it("el comprobante pendiente de un restaurante: pide en silencio de a uno y devuelve el primero o null; sin restaurante no pide", async () => {
    billing.getPaymentClaimsPageService.mockResolvedValue(makePage([makePaymentClaim()]));
    const { wrapper } = setup();
    renderHook(() => useEstablishmentPendingClaim(null), { wrapper });
    renderHook(() => useEstablishmentPendingClaim(12, false), { wrapper });
    expect(billing.getPaymentClaimsPageService).not.toHaveBeenCalled();

    const { result } = renderHook(() => useEstablishmentPendingClaim(12), { wrapper });

    await waitFor(() => expect(result.current.data?.id).toBe(makePaymentClaim().id));
    expect(billing.getPaymentClaimsPageService).toHaveBeenCalledWith({ page: 0, size: 1, status: "PENDING", establishmentId: 12 }, { silent: true });

    billing.getPaymentClaimsPageService.mockResolvedValue(makePage([]));
    const none = renderHook(() => useEstablishmentPendingClaim(15), { wrapper });
    await waitFor(() => expect(none.result.current.data).toBeNull());
  });
});
