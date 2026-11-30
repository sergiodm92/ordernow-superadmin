import { describe, expect, it } from "vitest";
import { changePasswordWith2FASchema, loginSchema } from "@/modules/auth/validations/authValidation";

const newPasswordIsValid = (newPassword: string) =>
  changePasswordWith2FASchema.isValidSync({ currentPassword: "x", newPassword, confirmPassword: newPassword });

describe("loginSchema", () => {
  it("la contraseña solo es obligatoria: el backend acepta cualquiera (el primer admin se crea con la que se envíe)", () => {
    expect(loginSchema.isValidSync({ email: "root@ordernow.com", password: "a" })).toBe(true);
    expect(loginSchema.isValidSync({ email: "root@ordernow.com", password: "" })).toBe(false);
  });

  it("valida el correo", () => {
    expect(loginSchema.isValidSync({ email: "no-es-un-correo", password: "x" })).toBe(false);
  });
});

describe("changePasswordWith2FASchema: misma regla que @ValidPassword del backend", () => {
  it.each([
    ["Abc#12", "mínimo de 6 caracteres"],
    ["Abcde1.", "punto"],
    ["Abcde1#x", "numeral (#)"],
    ["Abcde1^x", "circunflejo (^)"],
    ["Abcde1(x", "paréntesis"],
    ["Abcde1_x", "guion bajo"],
    ["Abcde1-x", "guion"],
    ["Abcde1[x", "corchete"],
    ["Abcde1\\x", "barra invertida"],
    ["Abcde1`x", "acento grave"],
    ["Abc de1!", "espacios en el medio"],
  ])("acepta %s (%s)", (password) => {
    expect(newPasswordIsValid(password)).toBe(true);
  });

  it.each([
    ["Ab1!x", "menos de 6 caracteres"],
    ["abcde1!x", "sin mayúscula"],
    ["ABCDE1!X", "sin minúscula"],
    ["Abcdef!x", "sin número"],
    ["Abcdef1x", "sin carácter especial"],
    ["Abcde1!" + "x".repeat(122), "más de 128 caracteres"],
  ])("rechaza %s (%s)", (password) => {
    expect(newPasswordIsValid(password)).toBe(false);
  });

  it("acepta exactamente 128 caracteres", () => {
    expect(newPasswordIsValid("Abcde1!" + "x".repeat(121))).toBe(true);
  });

  it("exige que la confirmación coincida", () => {
    expect(
      changePasswordWith2FASchema.isValidSync({ currentPassword: "x", newPassword: "Abcde1!x", confirmPassword: "otra" })
    ).toBe(false);
  });
});
