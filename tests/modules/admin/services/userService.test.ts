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
  createUserService,
  escapeSearchText,
  getUsersPageService,
  updateOwnerRoleService,
  updateStaffUserService,
  updateUserService,
} from "@/modules/admin/services/userService";

const pageOf = (data: unknown[] = [], total = 0) => ({ data: { success: true, data: { data, total, page: 1, size: 10 } } });

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue(pageOf());
});

describe("getUsersPageService: la base de la página", () => {
  // La UI cuenta las páginas desde 0 (el Pager), el backend desde 1 en /users/all y en /users/search.
  // Este servicio es el único lugar que convierte.
  it("la página 0 de la UI es la página 1 del backend", async () => {
    await getUsersPageService({ page: 0, size: 10 });

    expect(api.get).toHaveBeenCalledWith("/users/all", { params: { page: 1, size: 10 } });
  });

  it("la página 4 de la UI es la página 5 del backend", async () => {
    await getUsersPageService({ page: 4, size: 25 });

    expect(api.get).toHaveBeenCalledWith("/users/all", { params: { page: 5, size: 25 } });
  });

  it("nunca pide la página 0 al backend (daría 400)", async () => {
    for (const page of [0, 1, 2, 7]) {
      api.get.mockClear();
      await getUsersPageService({ page, size: 10 });
      expect(api.get.mock.calls[0][1].params.page).toBeGreaterThanOrEqual(1);
    }
  });

  it("también convierte cuando busca por texto", async () => {
    await getUsersPageService({ page: 2, size: 10, query: "garcia" });

    expect(api.get).toHaveBeenCalledWith("/users/search", { params: { page: 3, size: 10, query: "garcia" } });
  });

  it("devuelve lo que trae el backend: la página, el total y los usuarios", async () => {
    api.get.mockResolvedValue(pageOf([{ id: "u1" }], 41));

    const result = await getUsersPageService({ page: 0, size: 10 });

    expect(result.total).toBe(41);
    expect(result.data).toEqual([{ id: "u1" }]);
  });
});

describe("getUsersPageService: la búsqueda", () => {
  it("sin texto (o solo espacios) lista con /users/all y no busca", async () => {
    await getUsersPageService({ page: 0, size: 10, query: "   " });

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get.mock.calls[0][0]).toBe("/users/all");
  });

  it("con texto usa /users/search y le saca los espacios de los costados", async () => {
    await getUsersPageService({ page: 0, size: 10, query: "  ana@  " });

    expect(api.get).toHaveBeenCalledWith("/users/search", { params: { page: 1, size: 10, query: "ana@" } });
  });

  it("escapa % y _ para que no actúen como comodines del ILIKE del backend", async () => {
    await getUsersPageService({ page: 0, size: 10, query: "100%_ok" });

    expect(api.get.mock.calls[0][1].params.query).toBe("100\\%\\_ok");
  });
});

describe("getUsersPageService: solo las cuentas sin establecimiento", () => {
  it("con unassigned lista /users/all?unassigned=true, con la misma conversión de página (0 de la UI es 1 del backend)", async () => {
    await getUsersPageService({ page: 0, size: 10, unassigned: true });

    expect(api.get).toHaveBeenCalledWith("/users/all", { params: { page: 1, size: 10, unassigned: true } });
  });

  it("la página 2 de la UI es la 3 del backend también con unassigned", async () => {
    await getUsersPageService({ page: 2, size: 10, unassigned: true });

    expect(api.get.mock.calls[0][1].params).toEqual({ page: 3, size: 10, unassigned: true });
  });

  it("con texto busca en /users/search?unassigned=true, con el texto escapado y sin espacios", async () => {
    await getUsersPageService({ page: 1, size: 10, query: "  50%_off ", unassigned: true });

    expect(api.get).toHaveBeenCalledWith("/users/search", {
      params: { page: 2, size: 10, query: "50\\%\\_off", unassigned: true },
    });
  });

  it("sin la marca no manda `unassigned` (ni false: el backend lo lee como 'sin filtro', no como 'solo con establecimiento')", async () => {
    await getUsersPageService({ page: 0, size: 10 });
    await getUsersPageService({ page: 0, size: 10, unassigned: false });
    await getUsersPageService({ page: 0, size: 10, query: "ana", unassigned: false });

    for (const [, config] of api.get.mock.calls) {
      expect(config.params).not.toHaveProperty("unassigned");
    }
  });

  it("devuelve el total que cuenta solo esas cuentas", async () => {
    api.get.mockResolvedValue(pageOf([{ id: "u1" }], 23));

    const result = await getUsersPageService({ page: 0, size: 10, unassigned: true });

    expect(result.total).toBe(23);
  });
});

describe("escapeSearchText", () => {
  it.each([
    ["garcia", "garcia"],
    ["a_b", "a\\_b"],
    ["50%", "50\\%"],
    ["a\\b", "a\\\\b"],
  ])("%s -> %s", (text, expected) => {
    expect(escapeSearchText(text)).toBe(expected);
  });
});

describe("updateUserService y createUserService", () => {
  it("PUT /users/{id} manda el cuerpo sin el id (el id va en la URL)", async () => {
    api.put.mockResolvedValue({ data: { data: {} } });

    await updateUserService({ id: "u1", firstName: "Ana", phoneNumber: null });

    expect(api.put).toHaveBeenCalledWith("/users/u1", { firstName: "Ana", phoneNumber: null });
  });

  it("POST /auth/register tiene 30 s de plazo (hashea y manda el mail antes de responder; un timeout deja al admin sin la contraseña)", async () => {
    api.post.mockResolvedValue({ data: { data: {} } });

    await createUserService({ email: "a@b.com", firstName: "Ana", lastName: "García", password: "S3cret!pass" } as never);

    expect(api.post).toHaveBeenCalledWith("/auth/register", expect.anything(), { timeout: 30000 });
  });

  it("POST /auth/register manda el cuerpo tal cual", async () => {
    api.post.mockResolvedValue({ data: { data: {} } });
    const body = { email: "a@b.com", password: "S3cret!pass", firstName: "Ana", lastName: "García" };

    await createUserService(body);

    expect(api.post).toHaveBeenCalledWith("/auth/register", body, expect.objectContaining({ timeout: expect.any(Number) }));
  });
});

describe("updateStaffUserService", () => {
  it("PUT /users/{id}/staff manda solo { role } y el cliente no toastea el error (lo muestra el diálogo)", async () => {
    api.put.mockResolvedValue({ data: { data: { id: "u1" } } });

    const result = await updateStaffUserService("3f1c9b2e-8a4d-4c1e-9f2a-6b7d8e9f0a1b", { role: "ROLE_CASHIER" });

    expect(api.put).toHaveBeenCalledTimes(1);
    const [url, body, config] = api.put.mock.calls[0];
    expect(url).toBe("/users/3f1c9b2e-8a4d-4c1e-9f2a-6b7d8e9f0a1b/staff");
    expect(body).toStrictEqual({ role: "ROLE_CASHIER" });
    expect(config).toStrictEqual({ skipErrorToast: true });
    expect(result).toEqual({ id: "u1" });
  });

  it("aunque le pasen de más, el backend (forbidNonWhitelisted) solo recibe la clave role", async () => {
    api.put.mockResolvedValue({ data: { data: {} } });
    const sloppy = { role: "ROLE_DELIVERY", firstName: "Ana", roles: ["ROLE_SUPER_ADMIN"] } as never;

    await updateStaffUserService("u1", sloppy);

    expect(api.put.mock.calls[0][1]).toStrictEqual({ role: "ROLE_DELIVERY" });
  });

  it("deja pasar el error para que quien llama lo traduzca", async () => {
    const failure = new Error("403");
    api.put.mockRejectedValue(failure);

    await expect(updateStaffUserService("u1", { role: "ROLE_WAITER" })).rejects.toBe(failure);
  });
});

describe("updateOwnerRoleService", () => {
  const OWNER_ID = "3f1c9b2e-8a4d-4c1e-9f2a-6b7d8e9f0a1b";

  it("PUT /users/{id}/admin-role manda solo { role } y el cliente no toastea el error (lo muestra el diálogo)", async () => {
    api.put.mockResolvedValue({ data: { data: { id: OWNER_ID, ownedEstablishments: 3 } } });

    const result = await updateOwnerRoleService(OWNER_ID, { role: "ROLE_MULTI_ADMIN" });

    expect(api.put).toHaveBeenCalledTimes(1);
    const [url, body, config] = api.put.mock.calls[0];
    expect(url).toBe(`/users/${OWNER_ID}/admin-role`);
    expect(body).toStrictEqual({ role: "ROLE_MULTI_ADMIN" });
    expect(config).toStrictEqual({ skipErrorToast: true });
    // Devuelve el usuario con la cantidad de establecimientos, ya sin el sobre { data }
    expect(result).toEqual({ id: OWNER_ID, ownedEstablishments: 3 });
  });

  it("aunque le pasen de más, el backend (forbidNonWhitelisted) solo recibe la clave role", async () => {
    api.put.mockResolvedValue({ data: { data: {} } });
    const sloppy = { role: "ROLE_ADMIN", firstName: "Ana", roles: ["ROLE_SUPER_ADMIN"] } as never;

    await updateOwnerRoleService("u1", sloppy);

    expect(api.put.mock.calls[0][1]).toStrictEqual({ role: "ROLE_ADMIN" });
  });

  it("deja pasar el error para que quien llama lo traduzca", async () => {
    const failure = new Error("409");
    api.put.mockRejectedValue(failure);

    await expect(updateOwnerRoleService("u1", { role: "ROLE_ADMIN" })).rejects.toBe(failure);
  });
});
