import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/config/api.axios", () => ({ default: api }));

import {
  MAX_SUBSCRIPTION_USER_IDS,
  getUsersSubscriptionsService,
  removeAssignedPlanService,
} from "@/modules/admin/services/subscriptionService";
import { makeCodedAxiosError } from "../../../helpers/rbac";
import { makeSubscription } from "../../../helpers/subscriptions";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getUsersSubscriptionsService", () => {
  it("pide todos los ids en una sola llamada, como una lista separada por comas (no como userIds[])", async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [makeSubscription()] } });

    const result = await getUsersSubscriptionsService(["a", "b"]);

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/users", { params: { userIds: "a,b" } });
    expect(result).toEqual([makeSubscription()]);
  });

  it("no repite ids", async () => {
    api.get.mockResolvedValue({ data: { data: [] } });

    await getUsersSubscriptionsService(["a", "b", "a"]);

    expect(api.get).toHaveBeenCalledWith("/subscriptions/admin/users", { params: { userIds: "a,b" } });
  });

  it("sin ids no llama al backend: respondería 400", async () => {
    await expect(getUsersSubscriptionsService([])).resolves.toEqual([]);
    expect(api.get).not.toHaveBeenCalled();
  });

  it("no pide más ids de los que admite el backend", async () => {
    api.get.mockResolvedValue({ data: { data: [] } });
    const ids = Array.from({ length: MAX_SUBSCRIPTION_USER_IDS + 5 }, (_, i) => `user-${i}`);

    await getUsersSubscriptionsService(ids);

    const { userIds } = api.get.mock.calls[0][1].params as { userIds: string };
    expect(userIds.split(",")).toHaveLength(MAX_SUBSCRIPTION_USER_IDS);
  });
});

describe("removeAssignedPlanService", () => {
  it("hace PUT al plan del usuario con FREE (lo único que acepta el backend) y devuelve la suscripción", async () => {
    const free = makeSubscription({ userId: "user-9" });
    api.put.mockResolvedValue({ data: { success: true, data: free } });

    const result = await removeAssignedPlanService("user-9");

    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.put.mock.calls[0].slice(0, 2)).toEqual(["/subscriptions/admin/users/user-9/plan", { planType: "FREE" }]);
    expect(result).toEqual(free);
  });

  it("deja pasar el error del backend para que quien llama muestre su mensaje", async () => {
    const failure = new Error("409");
    api.put.mockRejectedValue(failure);

    await expect(removeAssignedPlanService("user-9")).rejects.toBe(failure);
  });

  it("solo calla el aviso del interceptor cuando el panel redacta el rechazo: un plan pago ya no se asigna al dueño", async () => {
    api.put.mockResolvedValue({ data: { data: makeSubscription() } });
    await removeAssignedPlanService("user-9");
    const skip = api.put.mock.calls[0][2].skipErrorToast as (error: unknown) => boolean;

    expect(skip(makeCodedAxiosError(409, "PLAN_ASSIGNMENT_IS_PER_RESTAURANT", "A plan is given to one restaurant", { planType: "PRO" }))).toBe(true);
    // The backend words this one in Spanish for this very action: the interceptor's toast stays.
    expect(skip(makeCodedAxiosError(409, "SUBSCRIPTION_BILLED_BY_PROVIDER", "El usuario tiene una suscripción que cobra Stripe", { paymentProvider: "STRIPE" }))).toBe(false);
    expect(skip(new Error("network"))).toBe(false);
  });
});
