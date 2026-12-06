import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/config/api.axios", () => ({ default: api }));

import { getSubscribersService, SUBSCRIBERS_TIMEOUT_MS } from "@/modules/billing/services/billingService";
import { makeSubscriber, makeUnpaidSubscriber } from "../../helpers/billing";

const envelope = (data: unknown) => ({ data: { success: true, message: "ok", data } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getSubscribersService", () => {
  it("pide a /subscriptions/admin/subscribers, sin paginar y con más tiempo que las otras lecturas", async () => {
    api.get.mockResolvedValue(envelope([makeSubscriber()]));

    await getSubscribersService();

    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/subscribers", { timeout: SUBSCRIBERS_TIMEOUT_MS });
    expect(SUBSCRIBERS_TIMEOUT_MS).toBeGreaterThan(10_000);
  });

  it("devuelve el id y los montos como número (bigint y numeric pueden llegar como texto)", async () => {
    const raw = makeSubscriber({
      establishmentId: "12" as unknown as number,
      amountDue: "135000.50" as unknown as number,
      lastPayment: { paidAt: "2026-12-04T15:00:00.000Z", amount: "126000.00" as unknown as number, currency: "ARS", periodEnd: null },
    });
    api.get.mockResolvedValue(envelope([raw]));

    const [row] = await getSubscribersService();

    expect(row).toMatchObject({ establishmentId: 12, amountDue: 135000.5, lastPayment: { amount: 126000 } });
  });

  it("lo que no se debe ni se pagó conserva el null: no lo vuelve 0", async () => {
    api.get.mockResolvedValue(envelope([makeUnpaidSubscriber({ amountDue: null, lastPayment: null })]));

    const [row] = await getSubscribersService();

    expect(row.amountDue).toBeNull();
    expect(row.lastPayment).toBeNull();
  });

  it("un backend que no manda pendingClaim se lee como «sin comprobante»", async () => {
    const raw = makeSubscriber() as Record<string, unknown>;
    delete raw.pendingClaim;
    api.get.mockResolvedValue(envelope([raw]));

    const [row] = await getSubscribersService();

    expect(row.pendingClaim).toBe(false);
  });

  it("si lo que llega no es una lista, devuelve una vacía en vez de romper", async () => {
    api.get.mockResolvedValue(envelope(null));

    await expect(getSubscribersService()).resolves.toEqual([]);
  });

  it("un error de la red se propaga: la pantalla lo explica", async () => {
    api.get.mockRejectedValue(new Error("timeout"));

    await expect(getSubscribersService()).rejects.toThrow("timeout");
  });
});
