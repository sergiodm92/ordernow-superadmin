import { describe, expect, it } from "vitest";
import {
  DISCOUNTED_TERM_MONTHS,
  EXAMPLE_MONTHLY_PRICE_ARS,
  MAX_TERM_DISCOUNT_PERCENT,
  termDiscountOf,
  termExample,
  termLabel,
} from "@/modules/admin/utils/billingTerms";

describe("períodos con descuento", () => {
  it("son 3, 6 y 12 meses: el mensual no tiene descuento", () => {
    expect(DISCOUNTED_TERM_MONTHS).toEqual([3, 6, 12]);
  });

  it("el tope es el del backend: 90 %", () => {
    expect(MAX_TERM_DISCOUNT_PERCENT).toBe(90);
  });

  it("termLabel dice los meses", () => {
    expect(termLabel(6)).toBe("6 meses");
  });
});

describe("termDiscountOf", () => {
  const terms = [
    { months: 1, discountPercent: 0 },
    { months: 3, discountPercent: 5 },
    { months: 6, discountPercent: 10 },
  ] as const;

  it("busca el período en lo que contestó el backend", () => {
    expect(termDiscountOf(terms, 3)).toBe(5);
    expect(termDiscountOf(terms, 6)).toBe(10);
  });

  it("un período que no vino, o sin respuesta todavía, no tiene descuento", () => {
    expect(termDiscountOf(terms, 12)).toBe(0);
    expect(termDiscountOf(undefined, 3)).toBe(0);
  });
});

describe("termExample", () => {
  it("el ejemplo del pedido: con 10 %, 6 meses de un plan de $ 39.000 salen $ 210.600", () => {
    expect(EXAMPLE_MONTHLY_PRICE_ARS).toBe(39_000);
    expect(termExample(6, 10)).toBe("Con 10 %, 6 meses de un plan de $ 39.000 salen $ 210.600.");
  });

  it("con 0 % salen los meses completos", () => {
    expect(termExample(3, 0)).toBe("Con 0 %, 3 meses de un plan de $ 39.000 salen $ 117.000.");
  });

  it("redondea al peso", () => {
    // 39.000 x 12 x 0,67 = 313.560 (exacto); 39.000 x 3 x 0,93 = 108.810; un porcentaje raro no deja centavos.
    expect(termExample(12, 33)).toBe("Con 33 %, 12 meses de un plan de $ 39.000 salen $ 313.560.");
    expect(termExample(3, 7)).toBe("Con 7 %, 3 meses de un plan de $ 39.000 salen $ 108.810.");
  });
});
