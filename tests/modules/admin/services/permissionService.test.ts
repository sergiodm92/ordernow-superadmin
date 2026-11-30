import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/config/api.axios", () => ({ default: api }));

import {
  createPermissionService,
  deletePermissionService,
  updatePermissionService,
} from "@/modules/admin/services/permissionService";
import { makePermission } from "../../../helpers/rbac";

beforeEach(() => {
  vi.clearAllMocks();
  api.put.mockResolvedValue({ data: { data: makePermission() } });
  api.post.mockResolvedValue({ data: { data: makePermission() } });
  api.delete.mockResolvedValue({});
});

describe("permissionService", () => {
  it("createPermissionService hace POST /permissions con name y description", async () => {
    await createPermissionService({ name: "report:export", description: "Export reports" });

    expect(api.post).toHaveBeenCalledWith("/permissions", { name: "report:export", description: "Export reports" });
  });

  it("updatePermissionService hace PUT /permissions/{id} con name y description (sin el id en el cuerpo)", async () => {
    await updatePermissionService({ id: "perm-1", name: "report:export", description: "Export reports" });

    expect(api.put).toHaveBeenCalledWith("/permissions/perm-1", {
      name: "report:export",
      description: "Export reports",
    });
  });

  it("devuelve el permiso del sobre { data } de la respuesta", async () => {
    const saved = makePermission({ id: "perm-1" });
    api.put.mockResolvedValue({ data: { data: saved } });

    await expect(updatePermissionService({ id: "perm-1", name: "a:b", description: "c" })).resolves.toEqual(saved);
  });

  // El 409 del backend ("Data integrity violation") no dice que un rol todavía otorga el permiso.
  it("deletePermissionService hace DELETE /permissions/{id} y apaga el toast del interceptor", async () => {
    await deletePermissionService("perm-1");

    expect(api.delete).toHaveBeenCalledWith("/permissions/perm-1", { skipErrorToast: true });
  });
});
