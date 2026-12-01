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
  getEstablishmentService,
  getEstablishmentsOverviewService,
  getEstablishmentsService,
} from "@/modules/admin/services/establishmentService";
import { makeOverview } from "../../../helpers/establishments";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getEstablishmentsOverviewService", () => {
  it("pide GET /establishments/overview y devuelve el arreglo del sobre `data` tal cual", async () => {
    const rows = [makeOverview({ id: 1 }), makeOverview({ id: 2, owner: null })];
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: rows } });

    const result = await getEstablishmentsOverviewService();

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith("/establishments/overview");
    expect(result).toEqual(rows);
  });

  it("deja pasar el error de la petición para que el hook muestre el estado de error", async () => {
    api.get.mockRejectedValue(new Error("Request failed"));

    await expect(getEstablishmentsOverviewService()).rejects.toThrow("Request failed");
  });
});

describe("getEstablishmentService", () => {
  it("pide GET /establishments/{id} y convierte el id (bigint) a número", async () => {
    api.get.mockResolvedValue({ data: { data: { id: "12", name: "La Parrilla", userOwnerId: "u1" } } });

    const result = await getEstablishmentService(12);

    expect(api.get).toHaveBeenCalledWith("/establishments/12");
    expect(result).toMatchObject({ id: 12, name: "La Parrilla" });
  });
});

describe("getEstablishmentsService", () => {
  it("convierte los ids (bigint) a número", async () => {
    api.get.mockResolvedValue({ data: { data: [{ id: "7", name: "A" }] } });

    expect(await getEstablishmentsService()).toEqual([{ id: 7, name: "A" }]);
    expect(api.get).toHaveBeenCalledWith("/establishments");
  });
});
