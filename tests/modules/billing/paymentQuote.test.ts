import { describe, expect, it } from "vitest";
import {
  amountDiffersFromQuote,
  coveragePreview,
  findQuotePrice,
  formatAmountInput,
  parseAmountInput,
  quotePayment,
} from "@/modules/billing/utils/paymentQuote";
import { makeBilling } from "../../helpers/billing";

const quote = makeBilling().quote;
const withDiscount = (percent: number) => ({
  ...quote,
  discount: { discountPercent: percent, discountSource: "GRANT" as const, grantId: "g1" },
});

describe("quotePayment", () => {
  it("el monto esperado es el precio de lista por los meses", () => {
    expect(quotePayment(quote, "PRO", 3)).toEqual({
      planType: "PRO",
      monthlyPrice: 50000,
      months: 3,
      listAmount: 150000,
      discountPercent: null,
      expectedAmount: 150000,
    });
  });

  it("con una bonificación de descuento vigente, el esperado es el de lista menos el porcentaje", () => {
    const result = quotePayment(withDiscount(50), "PRO", 6);

    expect(result).toMatchObject({ listAmount: 300000, discountPercent: 50, expectedAmount: 150000 });
  });

  it("redondea al centavo sin errores de punto flotante (19999 × 33 % = 13399,33)", () => {
    const result = quotePayment({ ...withDiscount(33), prices: [{ planType: "BASIC", displayName: "Basic", monthlyPriceArs: 19999 }] }, "BASIC", 1);

    expect(result?.expectedAmount).toBe(13399.33);
  });

  it("no hay cotización si el plan no tiene precio todavía, no está en la lista o faltan datos", () => {
    expect(quotePayment(quote, "ENTERPRISE", 1)).toBeNull();
    expect(quotePayment(quote, "FREE", 1)).toBeNull();
    expect(quotePayment(undefined, "PRO", 1)).toBeNull();
  });

  it.each([0, 13, 1.5, Number.NaN, -2])("%s meses no es una cantidad válida: sin cotización", (months) => {
    expect(quotePayment(quote, "PRO", months)).toBeNull();
  });
});

describe("findQuotePrice", () => {
  it("encuentra el precio del plan, o undefined", () => {
    expect(findQuotePrice(quote, "BASIC")?.monthlyPriceArs).toBe(20000);
    expect(findQuotePrice(quote, "FREE")).toBeUndefined();
  });
});

describe("amountDiffersFromQuote", () => {
  const expected = quotePayment(quote, "PRO", 3)!;

  it("el monto igual a la cotización no avisa", () => {
    expect(amountDiffersFromQuote(150000, expected)).toBe(false);
  });

  it("cualquier otro monto avisa, aunque sea por un peso o por un centavo", () => {
    expect(amountDiffersFromQuote(149999, expected)).toBe(true);
    expect(amountDiffersFromQuote(150000.01, expected)).toBe(true);
    expect(amountDiffersFromQuote(120000, expected)).toBe(true);
  });
});

describe("formatAmountInput y parseAmountInput", () => {
  it("un monto entero se escribe sin decimales y con centavos con coma", () => {
    expect(formatAmountInput(63000)).toBe("63000");
    expect(formatAmountInput(13399.33)).toBe("13399,33");
    expect(formatAmountInput(10.5)).toBe("10,50");
  });

  it("lo que formatAmountInput escribe, parseAmountInput lo lee igual", () => {
    expect(parseAmountInput(formatAmountInput(13399.33))).toBe(13399.33);
    expect(parseAmountInput(formatAmountInput(150000))).toBe(150000);
  });

  it.each([
    ["126000", 126000],
    ["126000,50", 126000.5],
    ["126000.5", 126000.5],
    ["  0,01 ", 0.01],
  ])("acepta %s", (text, value) => {
    expect(parseAmountInput(text)).toBe(value);
  });

  it.each(["", "abc", "126.000", "126.000,50", "1,2,3", "12,345", "-5", "$ 100", "1e3"])(
    "rechaza %j: un separador de miles se podría leer mal y registrar mil veces menos",
    (text) => {
      expect(parseAmountInput(text)).toBeUndefined();
    }
  );
});

describe("coveragePreview", () => {
  it("el período termina los meses elegidos después, con el día del mes conservado", () => {
    const preview = coveragePreview(new Date(2026, 11, 4), 3)!;

    expect(preview.end).toEqual(new Date(2027, 2, 4));
  });

  it("el 31 de enero más un mes es el 28 de febrero, no el 3 de marzo (igual que el backend)", () => {
    expect(coveragePreview(new Date(2027, 0, 31), 1)!.end).toEqual(new Date(2027, 1, 28));
    expect(coveragePreview(new Date(2028, 0, 31), 1)!.end).toEqual(new Date(2028, 1, 29));
  });

  it("12 meses cruzan el año", () => {
    expect(coveragePreview(new Date(2026, 5, 15), 12)!.end).toEqual(new Date(2027, 5, 15));
  });

  it("sin meses válidos o con una fecha rota no hay vista previa", () => {
    expect(coveragePreview(new Date(2026, 11, 4), 0)).toBeNull();
    expect(coveragePreview(new Date(2026, 11, 4), 13)).toBeNull();
    expect(coveragePreview(new Date("nope"), 3)).toBeNull();
  });
});
