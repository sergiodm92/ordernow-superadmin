import { describe, expect, it, vi } from "vitest";
import { generateTemporaryPassword, satisfiesBackendPasswordRules } from "@/modules/admin/utils/temporaryPassword";

// The backend's @ValidPassword (users/validators/password.validator.ts), written out again on purpose:
// the generator is checked against the rule itself, not against its own helper.
const BACKEND_RULE = (value: string) =>
  value.length >= 6 &&
  value.length <= 128 &&
  /[a-z]/.test(value) &&
  /[A-Z]/.test(value) &&
  /[0-9]/.test(value) &&
  /[.!@#$%^&*()_+\-=[\]{};':,<>?/~`|\\]/.test(value);

describe("generateTemporaryPassword", () => {
  it("siempre cumple la regla de contraseña del backend (muchas muestras)", () => {
    for (let i = 0; i < 2000; i += 1) {
      const password = generateTemporaryPassword();
      expect(BACKEND_RULE(password), password).toBe(true);
      expect(satisfiesBackendPasswordRules(password), password).toBe(true);
    }
  });

  it("también cumple la regla con el largo mínimo, con un largo intermedio y con el máximo", () => {
    for (const length of [8, 9, 12, 32, 128]) {
      for (let i = 0; i < 300; i += 1) {
        const password = generateTemporaryPassword(length);
        expect(password).toHaveLength(length);
        expect(BACKEND_RULE(password), password).toBe(true);
      }
    }
  });

  it("tiene 16 caracteres por defecto y no usa caracteres que se confunden (0 O 1 l I)", () => {
    for (let i = 0; i < 500; i += 1) {
      const password = generateTemporaryPassword();
      expect(password).toHaveLength(16);
      expect(password).not.toMatch(/[0O1lI]/);
    }
  });

  it("no repite: 500 contraseñas seguidas son todas distintas", () => {
    const passwords = new Set(Array.from({ length: 500 }, () => generateTemporaryPassword()));
    expect(passwords.size).toBe(500);
  });

  it("usa crypto.getRandomValues y no Math.random", () => {
    const random = vi.spyOn(Math, "random");
    const getRandomValues = vi.spyOn(globalThis.crypto, "getRandomValues");

    generateTemporaryPassword();

    expect(getRandomValues).toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
    getRandomValues.mockRestore();
  });

  it("rechaza un largo fuera de rango, porque no podría garantizar las cuatro clases", () => {
    expect(() => generateTemporaryPassword(7)).toThrow(RangeError);
    expect(() => generateTemporaryPassword(129)).toThrow(RangeError);
    expect(() => generateTemporaryPassword(10.5)).toThrow(RangeError);
  });
});

describe("satisfiesBackendPasswordRules", () => {
  it.each([
    ["S3cret!pass", true],
    ["short1A!", true],
    ["sinmayuscula1!", false],
    ["SINMINUSCULA1!", false],
    ["SinNumero!!", false],
    ["SinEspecial12", false],
    ["Ab1!", false],
    [`Aa1!${"x".repeat(125)}`, false],
  ])("%s -> %s", (value, expected) => {
    expect(satisfiesBackendPasswordRules(value)).toBe(expected);
  });
});
