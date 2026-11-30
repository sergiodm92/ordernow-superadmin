import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROLE_LEVEL,
  MAX_ROLE_LEVEL,
  ROLE_LEVEL_MESSAGES,
  ROLE_NAME_MESSAGES,
  buildCreateRolePayload,
  buildUpdateRolePayload,
  createRoleSchema,
  editRoleSchema,
  getRoleFormDefaults,
  type RoleFormValues,
} from "@/modules/admin/validations/roleValidation";
import { makePermission, makeRole } from "../../../helpers/rbac";

const values = (overrides: Partial<RoleFormValues> = {}): RoleFormValues => ({
  name: "ROLE_HOST",
  description: "Greets guests",
  isDefault: false,
  level: 7,
  permissionIds: [],
  ...overrides,
});

describe("getRoleFormDefaults", () => {
  it("un rol nuevo arranca en el nivel que usa el backend (8), sin marca de por defecto ni permisos", () => {
    expect(getRoleFormDefaults()).toEqual({
      name: "",
      description: "",
      isDefault: false,
      level: DEFAULT_ROLE_LEVEL,
      permissionIds: [],
    });
    expect(DEFAULT_ROLE_LEVEL).toBe(8);
  });

  it("un rol existente trae sus datos y los ids de sus permisos", () => {
    const role = makeRole({
      level: 3,
      isDefault: true,
      permissions: [makePermission({ id: "p1" }), makePermission({ id: "p2", name: "user:update" })],
    });

    expect(getRoleFormDefaults(role)).toMatchObject({
      name: "ROLE_HOST",
      isDefault: true,
      level: 3,
      permissionIds: ["p1", "p2"],
    });
  });

  it("isDefault null del backend se lee como falso", () => {
    expect(getRoleFormDefaults(makeRole({ isDefault: null })).isDefault).toBe(false);
  });
});

describe("createRoleSchema", () => {
  it("guarda el nombre en mayúsculas y sin espacios", () => {
    const result = createRoleSchema.safeParse(values({ name: "  role_host " }));

    expect(result.success && result.data.name).toBe("ROLE_HOST");
  });

  it.each(["HOST", "ROLE_", "ROLE HOST", "ROLE-HOST"])("rechaza el nombre %s", (name) => {
    const result = createRoleSchema.safeParse(values({ name }));

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(ROLE_NAME_MESSAGES.format);
  });

  it("exige un nombre y una descripción", () => {
    const result = createRoleSchema.safeParse(values({ name: " ", description: "" }));

    expect(result.error?.issues.map((issue) => issue.message)).toEqual(
      expect.arrayContaining([ROLE_NAME_MESSAGES.required, "La descripción es requerida"])
    );
  });

  it.each([0, -1, MAX_ROLE_LEVEL + 1])("rechaza el nivel %s", (level) => {
    const result = createRoleSchema.safeParse(values({ level }));

    expect(result.error?.issues[0].message).toBe(ROLE_LEVEL_MESSAGES.range);
  });

  it("rechaza un nivel con decimales o vacío (NaN)", () => {
    expect(createRoleSchema.safeParse(values({ level: 2.5 })).success).toBe(false);
    expect(createRoleSchema.safeParse(values({ level: Number.NaN })).error?.issues[0].message).toBe(
      ROLE_LEVEL_MESSAGES.invalid
    );
  });

  it.each([1, 8, MAX_ROLE_LEVEL])("acepta el nivel %s", (level) => {
    expect(createRoleSchema.safeParse(values({ level })).success).toBe(true);
  });
});

describe("editRoleSchema", () => {
  it("no valida el nivel: un rol creado fuera de este formulario se puede seguir editando", () => {
    expect(editRoleSchema.safeParse(values({ level: 250 })).success).toBe(true);
  });

  it("sigue exigiendo nombre con ROLE_ y descripción", () => {
    expect(editRoleSchema.safeParse(values({ name: "HOST" })).success).toBe(false);
    expect(editRoleSchema.safeParse(values({ description: "" })).success).toBe(false);
  });
});

describe("payloads", () => {
  it("el alta manda level e isDefault junto con permissionIds (nunca `permissions`)", () => {
    const payload = buildCreateRolePayload(values({ level: 3, isDefault: true, permissionIds: ["p1"] }));

    expect(payload).toEqual({
      name: "ROLE_HOST",
      description: "Greets guests",
      isDefault: true,
      level: 3,
      permissionIds: ["p1"],
    });
    expect(payload).not.toHaveProperty("permissions");
  });

  // El backend responde 400 a `level` e `isDefault` en PUT /roles/{id} (forbidNonWhitelisted).
  it("la edición manda solo name, description y permissionIds", () => {
    const payload = buildUpdateRolePayload(values({ level: 3, isDefault: true, permissionIds: ["p1"] }));

    expect(Object.keys(payload).sort()).toEqual(["description", "name", "permissionIds"]);
  });

  it("la edición sin permisos marcados manda la lista vacía: así el backend los quita todos", () => {
    expect(buildUpdateRolePayload(values({ permissionIds: [] }))).toHaveProperty("permissionIds", []);
  });
});
