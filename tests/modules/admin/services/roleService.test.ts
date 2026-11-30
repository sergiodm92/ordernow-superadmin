import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/config/api.axios", () => ({ default: api }));

import { createRoleService, deleteRoleService, updateRoleService } from "@/modules/admin/services/roleService";
import type { UpdateRoleDto } from "@/modules/admin/types/role";
import { makeRole } from "../../../helpers/rbac";

beforeEach(() => {
  vi.clearAllMocks();
  api.put.mockResolvedValue({ data: { data: makeRole() } });
  api.post.mockResolvedValue({ data: { data: makeRole() } });
  api.delete.mockResolvedValue({});
});

describe("roleService", () => {
  it("createRoleService hace POST /roles con el cuerpo tal cual (level, isDefault y permissionIds)", async () => {
    const body = { name: "ROLE_HOST", description: "Host", isDefault: false, level: 7, permissionIds: ["p1"] };

    await createRoleService(body);

    expect(api.post).toHaveBeenCalledWith("/roles", body);
  });

  // PUT /roles/{id} responde 400 a cualquier propiedad que no conoce (level, isDefault).
  it("updateRoleService manda solo name, description y permissionIds, con el id en la URL", async () => {
    await updateRoleService({
      id: "role-1",
      name: "ROLE_HOST",
      description: "Host",
      permissionIds: ["p1"],
      level: 3,
      isDefault: true,
    } as UpdateRoleDto);

    const [url, body] = api.put.mock.calls[0];
    expect(url).toBe("/roles/role-1");
    expect(body).toEqual({ name: "ROLE_HOST", description: "Host", permissionIds: ["p1"] });
  });

  // El 409 del backend ("Data integrity violation") no dice que el rol tiene que perder sus permisos primero.
  it("deleteRoleService hace DELETE /roles/{id} y apaga el toast del interceptor", async () => {
    await deleteRoleService("role-1");

    expect(api.delete).toHaveBeenCalledWith("/roles/role-1", { skipErrorToast: true });
  });
});
