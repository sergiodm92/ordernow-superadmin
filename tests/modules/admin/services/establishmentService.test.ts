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
  createEstablishmentService,
  getEstablishmentPlatformDetailService,
  getEstablishmentService,
  getEstablishmentsOverviewService,
  getEstablishmentsOverviewWithMembersService,
  getEstablishmentsService,
} from "@/modules/admin/services/establishmentService";
import { makeDetailEstablishment, makeMember, makeOverview, makeOverviewWithMembers, makePlatformDetail } from "../../../helpers/establishments";
import { makeAxiosError, makeCodedAxiosError } from "../../../helpers/rbac";
import type { CreateEstablishmentDto } from "@/modules/admin/types/establishment";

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

describe("getEstablishmentsOverviewWithMembersService", () => {
  it("pide GET /establishments/overview con includeMembers=true (y solo eso: el backend rechaza otras claves)", async () => {
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: [] } });

    await getEstablishmentsOverviewWithMembersService();

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith("/establishments/overview", { params: { includeMembers: true } });
  });

  it("devuelve cada establecimiento con sus miembros, en el orden del servidor", async () => {
    const rows = [
      makeOverviewWithMembers({ id: 1, members: [makeMember({ id: "m-1" }), makeMember({ id: "m-2" })] }),
      makeOverviewWithMembers({ id: 2, members: [makeMember({ id: "m-3" })] }),
    ];
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: rows } });

    const result = await getEstablishmentsOverviewWithMembersService();

    expect(result).toEqual(rows);
    expect(result[0].members.map((member) => member.id)).toEqual(["m-1", "m-2"]);
  });

  it("un establecimiento que llegó sin `members` se lee como sin miembros", async () => {
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: [makeOverview({ id: 1 })] } });

    const [row] = await getEstablishmentsOverviewWithMembersService();

    expect(row.members).toEqual([]);
  });

  it("el overview liso sigue sin pedir los miembros", async () => {
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: [] } });

    await getEstablishmentsOverviewService();

    expect(api.get).toHaveBeenCalledWith("/establishments/overview");
  });

  it("deja pasar el error de la petición", async () => {
    api.get.mockRejectedValue(new Error("Request failed"));

    await expect(getEstablishmentsOverviewWithMembersService()).rejects.toThrow("Request failed");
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

describe("createEstablishmentService", () => {
  const dto = { name: "Sushi Kaze", userOwnerId: "owner-1" } as CreateEstablishmentDto;

  it("pide POST /establishments con el cuerpo tal cual y convierte el id (bigint) a número", async () => {
    api.post.mockResolvedValue({ data: { data: { id: "9", name: "Sushi Kaze" } } });

    const result = await createEstablishmentService(dto);

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith("/establishments", dto, { skipErrorToast: expect.any(Function) });
    expect(result).toMatchObject({ id: 9, name: "Sushi Kaze" });
  });

  // The 409 of the owner limit is worded inline by the dialog: only that failure skips the interceptor's toast.
  it("le pide al interceptor que no avise solo del 409 ESTABLISHMENT_LIMIT_REQUIRES_MULTI_ADMIN", async () => {
    api.post.mockResolvedValue({ data: { data: { id: "9" } } });
    await createEstablishmentService(dto);
    const { skipErrorToast } = api.post.mock.calls[0][2];

    expect(skipErrorToast(makeCodedAxiosError(409, "ESTABLISHMENT_LIMIT_REQUIRES_MULTI_ADMIN", "limit", { ownedEstablishments: 1 }))).toBe(true);
    expect(skipErrorToast(makeCodedAxiosError(409, "ESTABLISHMENT_HAS_HISTORY", "history"))).toBe(false);
    expect(skipErrorToast(makeAxiosError(400, "Establishment with this name already exists"))).toBe(false);
    expect(skipErrorToast(makeAxiosError(403, "Forbidden"))).toBe(false);
    expect(skipErrorToast(new Error("Network Error"))).toBe(false);
  });

  it("deja pasar el error de la petición", async () => {
    const refusal = makeCodedAxiosError(409, "ESTABLISHMENT_LIMIT_REQUIRES_MULTI_ADMIN", "limit", { ownedEstablishments: 1 });
    api.post.mockRejectedValue(refusal);

    await expect(createEstablishmentService(dto)).rejects.toBe(refusal);
  });
});

describe("getEstablishmentPlatformDetailService", () => {
  it("pide GET /establishments/{id}/platform-detail sin el aviso automático de error (la página explica el 404)", async () => {
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: makePlatformDetail() } });

    await getEstablishmentPlatformDetailService(12);

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith("/establishments/12/platform-detail", { skipErrorToast: true });
  });

  it("devuelve el detalle del sobre `data` con todos sus bloques", async () => {
    const detail = makePlatformDetail({ warnings: [] });
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: detail } });

    expect(await getEstablishmentPlatformDetailService(12)).toEqual(detail);
  });

  it("deja en null los bloques que el backend no pudo leer, sin inventar ceros", async () => {
    const detail = makePlatformDetail({ counts: null, plan: null, settings: null, payments: null, activity: null, warnings: ["plan: unavailable"] });
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: detail } });

    const result = await getEstablishmentPlatformDetailService(12);

    expect(result.counts).toBeNull();
    expect(result.plan).toBeNull();
    expect(result.settings).toBeNull();
    expect(result.payments).toBeNull();
    expect(result.activity).toBeNull();
    expect(result.warnings).toEqual(["plan: unavailable"]);
  });

  it("el id del establecimiento llega como número aunque el backend lo mande como texto", async () => {
    const detail = makePlatformDetail({ establishment: makeDetailEstablishment({ id: "12" as unknown as number }) });
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: detail } });

    expect((await getEstablishmentPlatformDetailService(12)).establishment.id).toBe(12);
  });

  it("lee como vacíos los miembros y los avisos que falten (un backend viejo)", async () => {
    const { members: _members, warnings: _warnings, ...rest } = makePlatformDetail();
    api.get.mockResolvedValue({ data: { success: true, message: "OK", data: rest } });

    const result = await getEstablishmentPlatformDetailService(12);

    expect(result.members).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("deja pasar el error de la petición (un 404 es la respuesta de «no existe»)", async () => {
    const error = makeAxiosError(404, "Establishment not found");
    api.get.mockRejectedValue(error);

    await expect(getEstablishmentPlatformDetailService(999)).rejects.toBe(error);
  });
});
