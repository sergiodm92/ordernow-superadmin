import { describe, expect, it } from "vitest";
import {
  TERM_DISCOUNT_MESSAGES,
  type BillingTermsFormValues,
  billingTermsSchema,
  buildBillingTermsPayload,
  getBillingTermsDefaults,
  getTermDiscountError,
  parseTermDiscountInput,
} from "@/modules/admin/validations/billingTermsValidation";

const values = (overrides: Partial<BillingTermsFormValues> = {}): BillingTermsFormValues => ({
  discount3: "5",
  discount6: "10",
  discount12: "20",
  ...overrides,
});

const errorsOf = (input: unknown): Record<string, string> => {
  const result = billingTermsSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message]));
};

describe("getTermDiscountError", () => {
  it.each(["0", "5", "10", "90", " 15 ", "007"])("acepta %s", (text) => {
    expect(getTermDiscountError(text)).toBeUndefined();
  });

  it("un campo vacío pide un número", () => {
    expect(getTermDiscountError("")).toBe(TERM_DISCOUNT_MESSAGES.required);
    expect(getTermDiscountError("   ")).toBe(TERM_DISCOUNT_MESSAGES.required);
  });

  it.each(["10.5", "10,5", "-5", "1e1", "diez", "10 %", "1 0"])("rechaza %s: no es un entero", (text) => {
    expect(getTermDiscountError(text)).toBe(TERM_DISCOUNT_MESSAGES.format);
  });

  it("rechaza más de 90", () => {
    expect(getTermDiscountError("91")).toBe(TERM_DISCOUNT_MESSAGES.max);
    expect(getTermDiscountError("100")).toBe(TERM_DISCOUNT_MESSAGES.max);
  });
});

describe("parseTermDiscountInput", () => {
  it("lee un entero de 0 a 90", () => {
    expect(parseTermDiscountInput("0")).toBe(0);
    expect(parseTermDiscountInput(" 90 ")).toBe(90);
  });

  it("lo que no es un entero de 0 a 90 devuelve NaN", () => {
    for (const text of ["", "91", "-1", "1.5", "abc"]) {
      expect(parseTermDiscountInput(text)).toBeNaN();
    }
  });
});

describe("billingTermsSchema", () => {
  it("acepta tres descuentos válidos", () => {
    expect(billingTermsSchema.safeParse(values()).success).toBe(true);
    expect(billingTermsSchema.safeParse(values({ discount3: "0", discount6: "0", discount12: "90" })).success).toBe(true);
  });

  it("el error cae en el campo del período que está mal", () => {
    const errors = errorsOf(values({ discount6: "95", discount12: "" }));

    expect(errors).toEqual({
      discount6: TERM_DISCOUNT_MESSAGES.max,
      discount12: TERM_DISCOUNT_MESSAGES.required,
    });
  });

  it("lo que no es texto se rechaza en español", () => {
    expect(errorsOf({ ...values(), discount3: 5 }).discount3).toBe(TERM_DISCOUNT_MESSAGES.required);
  });
});

describe("getBillingTermsDefaults", () => {
  it("toma el descuento guardado de cada período, como texto", () => {
    expect(
      getBillingTermsDefaults({
        terms: [
          { months: 1, discountPercent: 0 },
          { months: 3, discountPercent: 5 },
          { months: 6, discountPercent: 10 },
          { months: 12, discountPercent: 20 },
        ],
      })
    ).toEqual({ discount3: "5", discount6: "10", discount12: "20" });
  });

  it("sin datos, o con un período que no vino, es 0 (sin descuento)", () => {
    expect(getBillingTermsDefaults()).toEqual({ discount3: "0", discount6: "0", discount12: "0" });
    expect(getBillingTermsDefaults({ terms: [{ months: 6, discountPercent: 10 }] })).toEqual({
      discount3: "0",
      discount6: "10",
      discount12: "0",
    });
  });
});

describe("buildBillingTermsPayload", () => {
  it("manda los tres períodos con descuento, con el porcentaje como número entero, y nunca el mensual", () => {
    expect(buildBillingTermsPayload(values({ discount3: " 7 ", discount12: "0" }))).toEqual({
      terms: [
        { months: 3, discountPercent: 7 },
        { months: 6, discountPercent: 10 },
        { months: 12, discountPercent: 0 },
      ],
    });
  });
});
