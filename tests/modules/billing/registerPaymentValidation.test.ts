import { describe, expect, it } from "vitest";
import {
  AMOUNT_FORMAT_MESSAGE,
  PAYMENT_NOTES_MAX_LENGTH,
  PAYMENT_REFERENCE_MAX_LENGTH,
  parseMonths,
  toConfirmPaymentClaimBody,
  toRegisterPaymentBody,
  validateRegisterPayment,
  type RegisterPaymentForm,
} from "@/modules/billing/validations/registerPaymentValidation";

const now = new Date(2026, 11, 4, 18, 30);

const validForm = (overrides: Partial<RegisterPaymentForm> = {}): RegisterPaymentForm => ({
  establishmentId: 12,
  planType: "PRO",
  months: "3",
  periodStart: "",
  amount: "150000",
  method: "BANK_TRANSFER",
  paidAt: "2026-12-04",
  reference: "",
  notes: "",
  ...overrides,
});

describe("parseMonths", () => {
  it("solo enteros escritos con dígitos", () => {
    expect(parseMonths("3")).toBe(3);
    expect(parseMonths(" 12 ")).toBe(12);
    expect(Number.isNaN(parseMonths("1.5"))).toBe(true);
    expect(Number.isNaN(parseMonths(""))).toBe(true);
    expect(Number.isNaN(parseMonths("-1"))).toBe(true);
  });
});

describe("validateRegisterPayment", () => {
  it("un formulario completo no tiene errores", () => {
    expect(validateRegisterPayment(validForm(), now)).toEqual({});
  });

  it("faltan restaurante, plan, monto y fecha: cada campo dice qué falta", () => {
    const errors = validateRegisterPayment(validForm({ establishmentId: null, planType: "", amount: "", paidAt: "" }), now);

    expect(Object.keys(errors).sort()).toEqual(["amount", "establishmentId", "paidAt", "planType"]);
  });

  it.each(["0", "13", "1.5", "", "abc", "-3"])("%j meses no es válido (1 a 12)", (months) => {
    expect(validateRegisterPayment(validForm({ months }), now).months).toMatch(/1 a 12/);
  });

  it.each(["1", "12"])("%s meses sí", (months) => {
    expect(validateRegisterPayment(validForm({ months }), now).months).toBeUndefined();
  });

  it("el monto: con separador de miles lo rechaza explicando cómo escribirlo; cero y enormes también", () => {
    expect(validateRegisterPayment(validForm({ amount: "126.000" }), now).amount).toBe(AMOUNT_FORMAT_MESSAGE);
    expect(validateRegisterPayment(validForm({ amount: "0" }), now).amount).toMatch(/0,01/);
    expect(validateRegisterPayment(validForm({ amount: "10000000000" }), now).amount).toMatch(/demasiado grande/);
    expect(validateRegisterPayment(validForm({ amount: "0,01" }), now).amount).toBeUndefined();
    expect(validateRegisterPayment(validForm({ amount: "126000,50" }), now).amount).toBeUndefined();
  });

  it("la fecha del pago no puede ser futura ni de hace más de cinco años", () => {
    expect(validateRegisterPayment(validForm({ paidAt: "2026-12-05" }), now).paidAt).toMatch(/futuro/);
    expect(validateRegisterPayment(validForm({ paidAt: "2021-01-01" }), now).paidAt).toMatch(/cinco años/);
    expect(validateRegisterPayment(validForm({ paidAt: "2026-12-04" }), now).paidAt).toBeUndefined();
    expect(validateRegisterPayment(validForm({ paidAt: "2026-02-30" }), now).paidAt).toMatch(/Elige el día/);
  });

  it("el inicio del período, si se escribe, queda a menos de un año de hoy (un año equivocado dejaría al local sin cobertura)", () => {
    expect(validateRegisterPayment(validForm({ periodStart: "2028-01-01" }), now).periodStart).toMatch(/menos de un año/);
    expect(validateRegisterPayment(validForm({ periodStart: "2025-01-01" }), now).periodStart).toMatch(/menos de un año/);
    expect(validateRegisterPayment(validForm({ periodStart: "2027-03-01" }), now).periodStart).toBeUndefined();
    expect(validateRegisterPayment(validForm({ periodStart: "2026-12-04" }), now).periodStart).toBeUndefined();
    expect(validateRegisterPayment(validForm({ periodStart: "2026-02-30" }), now).periodStart).toMatch(/no es una fecha válida/);
  });

  it("referencia y notas tienen tope", () => {
    const errors = validateRegisterPayment(
      validForm({ reference: "x".repeat(PAYMENT_REFERENCE_MAX_LENGTH + 1), notes: "y".repeat(PAYMENT_NOTES_MAX_LENGTH + 1) }),
      now
    );

    expect(errors.reference).toMatch(/120/);
    expect(errors.notes).toMatch(/500/);
  });
});

describe("toRegisterPaymentBody", () => {
  it("manda solo los campos que el DTO declara, con los opcionales vacíos omitidos", () => {
    const body = toRegisterPaymentBody(validForm(), now);

    expect(Object.keys(body).sort()).toEqual(["amount", "currency", "establishmentId", "method", "months", "paidAt", "planType"]);
    expect(body).toMatchObject({ establishmentId: 12, planType: "PRO", months: 3, amount: 150000, currency: "ARS", method: "BANK_TRANSFER" });
  });

  it("incluye período, referencia y notas (recortadas) cuando se escribieron", () => {
    const body = toRegisterPaymentBody(validForm({ periodStart: "2026-12-20", reference: "  OP-9 ", notes: " llegó por la tarde " }), now);

    expect(body.periodStart).toBe(new Date(2026, 11, 20).toISOString());
    expect(body.reference).toBe("OP-9");
    expect(body.notes).toBe("llegó por la tarde");
  });

  it("el monto con coma se manda como número", () => {
    expect(toRegisterPaymentBody(validForm({ amount: "126000,50" }), now).amount).toBe(126000.5);
  });

  it("el pago de hoy llegó ahora; el de un día pasado, al mediodía de ese día; con zona horaria (ISO con Z)", () => {
    expect(toRegisterPaymentBody(validForm({ paidAt: "2026-12-04" }), now).paidAt).toBe(now.toISOString());
    expect(toRegisterPaymentBody(validForm({ paidAt: "2026-12-01" }), now).paidAt).toBe(new Date(2026, 11, 1, 12).toISOString());
    expect(toRegisterPaymentBody(validForm(), now).paidAt).toMatch(/Z$/);
  });

  it("un inicio de período de hoy empieza ahora", () => {
    expect(toRegisterPaymentBody(validForm({ periodStart: "2026-12-04" }), now).periodStart).toBe(now.toISOString());
  });
});

describe("toConfirmPaymentClaimBody", () => {
  it("es el cuerpo de «Registrar pago» SIN establishmentId (el backend lo rechaza: el restaurante sale del comprobante)", () => {
    const form = validForm({ reference: " OP-9 ", periodStart: "2026-12-10" });
    const body = toConfirmPaymentClaimBody(form, now);
    const { establishmentId, ...rest } = toRegisterPaymentBody(form, now);

    expect(establishmentId).toBe(12);
    expect(body).not.toHaveProperty("establishmentId");
    expect(body).toEqual(rest);
    expect(body).toMatchObject({ planType: "PRO", months: 3, amount: 150000, currency: "ARS", method: "BANK_TRANSFER", reference: "OP-9" });
  });
});
