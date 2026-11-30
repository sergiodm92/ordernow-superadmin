import * as z from "zod";
import type { CreateRoleDto, Role, UpdateRoleDto } from "../types/role";

/** What the backend uses when a role is created without a level: the least privileged rank. */
export const DEFAULT_ROLE_LEVEL = 8;
/** 1 is the most privileged (ROLE_SUPER_ADMIN). */
export const MIN_ROLE_LEVEL = 1;
/** The backend sets no upper bound; the form stops at a sane rank (the seeded roles go from 1 to 8). */
export const MAX_ROLE_LEVEL = 99;

export const ROLE_NAME_MESSAGES = {
  required: "El nombre es requerido",
  format: "Debe empezar con ROLE_ y usar solo letras, números y guiones bajos (ej. ROLE_HOST).",
} as const;

export const ROLE_LEVEL_MESSAGES = {
  invalid: `Ingresa un número entero de ${MIN_ROLE_LEVEL} a ${MAX_ROLE_LEVEL}.`,
  range: `El nivel va de ${MIN_ROLE_LEVEL} (máximo privilegio) a ${MAX_ROLE_LEVEL}.`,
} as const;

const nameSchema = z
  .string()
  .trim()
  .min(1, ROLE_NAME_MESSAGES.required)
  // Checks run in order: the name is upper-cased before the pattern is tested, so "role_host" is saved as ROLE_HOST.
  .toUpperCase()
  .regex(/^ROLE_[A-Z0-9_]+$/, ROLE_NAME_MESSAGES.format);

const levelSchema = z
  .number({ required_error: ROLE_LEVEL_MESSAGES.invalid, invalid_type_error: ROLE_LEVEL_MESSAGES.invalid })
  .int(ROLE_LEVEL_MESSAGES.invalid)
  .min(MIN_ROLE_LEVEL, ROLE_LEVEL_MESSAGES.range)
  .max(MAX_ROLE_LEVEL, ROLE_LEVEL_MESSAGES.range);

const createFields = {
  name: nameSchema,
  description: z.string().trim().min(1, "La descripción es requerida"),
  isDefault: z.boolean(),
  level: levelSchema,
  permissionIds: z.array(z.string()),
};

/** Alta: `level` and `isDefault` are chosen here and fixed afterwards. */
export const createRoleSchema = z.object(createFields);

/**
 * Edición: the backend ignores (rejects) `level` and `isDefault`, so the form only shows them. They
 * stay in the values so the form keeps one shape, but they are not validated (a role created
 * elsewhere may carry a level outside the range above) and `buildUpdateRolePayload` never copies them.
 */
export const editRoleSchema = z.object({
  ...createFields,
  level: z.number(),
});

export type RoleFormValues = z.infer<typeof createRoleSchema>;
export type RoleFormMode = "create" | "edit";

export const getRoleFormSchema = (mode: RoleFormMode) => (mode === "edit" ? editRoleSchema : createRoleSchema);

/** Initial form values. Without a role (create): empty, not default, level 8 (the backend's default). */
export const getRoleFormDefaults = (role?: Role | null): RoleFormValues => ({
  name: role?.name ?? "",
  description: role?.description ?? "",
  isDefault: role?.isDefault ?? false,
  level: role?.level ?? DEFAULT_ROLE_LEVEL,
  permissionIds: role?.permissions.map((permission) => permission.id) ?? [],
});

/** POST /roles body: the only one that carries `level` and `isDefault`. */
export const buildCreateRolePayload = (values: RoleFormValues): CreateRoleDto => ({
  name: values.name,
  description: values.description,
  isDefault: values.isDefault,
  level: values.level,
  permissionIds: values.permissionIds,
});

/**
 * PUT /roles/{id} body. It never carries `level` or `isDefault` (the backend answers 400 to them) and
 * `permissionIds` REPLACES the role's permissions: an empty list leaves the role without any.
 */
export const buildUpdateRolePayload = (values: RoleFormValues): Omit<UpdateRoleDto, "id"> => ({
  name: values.name,
  description: values.description,
  permissionIds: values.permissionIds,
});
