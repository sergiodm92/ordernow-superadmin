import { describe, expect, it } from "vitest";
import { createUserSchema, editUserSchema } from "@/modules/admin/validations/userValidation";

const validCreate = { email: "ana@example.com", firstName: "Ana", lastName: "García", phoneNumber: "", roles: ["ROLE_ADMIN"] };

describe("createUserSchema", () => {
  it("acepta un usuario válido, con el teléfono vacío (el backend lo tiene como opcional)", async () => {
    await expect(createUserSchema.validate(validCreate)).resolves.toMatchObject({ email: "ana@example.com" });
  });

  it.each([
    [{ email: "no-es-un-email" }, "Email inválido"],
    [{ email: "" }, "El email es requerido"],
    [{ firstName: "A" }, "Mínimo 2 caracteres"],
    [{ lastName: "" }, "El apellido es requerido"],
    [{ firstName: "x".repeat(51) }, "Máximo 50 caracteres"],
    [{ roles: [] }, "Selecciona al menos un rol"],
    [{ phoneNumber: "abc" }, "Teléfono inválido"],
  ])("rechaza %j", async (override, message) => {
    await expect(createUserSchema.validate({ ...validCreate, ...override })).rejects.toThrow(message);
  });

  it("recorta los espacios de los costados", async () => {
    const result = await createUserSchema.validate({ ...validCreate, email: "  ana@example.com ", firstName: " Ana " });

    expect(result.email).toBe("ana@example.com");
    expect(result.firstName).toBe("Ana");
  });
});

describe("editUserSchema", () => {
  const validEdit = { email: "ana@example.com", firstName: "Ana", lastName: "García", phoneNumber: "" };

  it("el teléfono es opcional (el backend lo acepta vacío)", async () => {
    await expect(editUserSchema.validate(validEdit)).resolves.toMatchObject({ phoneNumber: "" });
  });

  it("no pide ni acepta roles: el backend los ignora al editar", async () => {
    const result = await editUserSchema.validate({ ...validEdit, roles: ["ROLE_ADMIN"] }, { stripUnknown: true });

    expect(result).not.toHaveProperty("roles");
  });

  it("rechaza un teléfono con un formato que el backend no acepta", async () => {
    await expect(editUserSchema.validate({ ...validEdit, phoneNumber: "+54 11 5555-1234 interno 22" })).rejects.toThrow(
      "Teléfono inválido"
    );
  });
});
