import { describe, expect, it } from "vitest";
import {
  PRICING_FEATURE_LABEL_MAX_LENGTH,
  keepCatalogCodes,
  moveFeatureCode,
  pricingFeatureCodes,
  pricingFeatureLabel,
  pricingFeatureLabelError,
  removedFromPlansMessage,
} from "@/modules/admin/utils/pricingFeatures";
import { makePricingCatalog, makePricingFeature } from "../../../helpers/plans";

describe("pricingFeatureCodes", () => {
  it("son los códigos del catálogo, en su orden", () => {
    expect(pricingFeatureCodes(makePricingCatalog())).toEqual([
      "QR",
      "KITCHEN",
      "TABLES",
      "OPTIONS",
      "PROMOTIONS",
      "PAYMENTS",
      "BRAND",
      "ACCOUNTS",
      "SPLIT",
    ]);
    expect(pricingFeatureCodes([])).toEqual([]);
  });
});

describe("pricingFeatureLabel", () => {
  const catalog = [
    makePricingFeature({ code: "QR", labelEs: "Carta online con QR" }),
    makePricingFeature({ code: "REPORTES_DE_VENTAS", labelEs: "Reportes de ventas", displayOrder: 1 }),
  ];

  it("es la línea en español del código", () => {
    expect(pricingFeatureLabel(catalog, "QR")).toBe("Carta online con QR");
    expect(pricingFeatureLabel(catalog, "REPORTES_DE_VENTAS")).toBe("Reportes de ventas");
  });

  it("un código que el catálogo no tiene se muestra como el código", () => {
    expect(pricingFeatureLabel(catalog, "BORRADA")).toBe("BORRADA");
  });

  it("sin catálogo (todavía no llegó o no se pudo leer) también muestra el código", () => {
    expect(pricingFeatureLabel(undefined, "QR")).toBe("QR");
  });
});

describe("keepCatalogCodes", () => {
  it("deja solo lo que el catálogo tiene, en el orden del catálogo", () => {
    expect(keepCatalogCodes(["SPLIT", "QR", "BORRADA", "KITCHEN"], ["QR", "KITCHEN", "TABLES", "SPLIT"])).toEqual([
      "QR",
      "KITCHEN",
      "SPLIT",
    ]);
  });

  it("una selección vacía o un catálogo vacío dan vacío", () => {
    expect(keepCatalogCodes([], ["QR"])).toEqual([]);
    expect(keepCatalogCodes(["QR"], [])).toEqual([]);
  });
});

describe("pricingFeatureLabelError", () => {
  it("acepta una línea con texto, también con espacios alrededor", () => {
    expect(pricingFeatureLabelError("Reportes de ventas")).toBeUndefined();
    expect(pricingFeatureLabelError("  Reportes  ")).toBeUndefined();
  });

  it("rechaza una línea vacía o solo de espacios", () => {
    expect(pricingFeatureLabelError("")).toBe("No puede estar vacío.");
    expect(pricingFeatureLabelError("   ")).toBe("No puede estar vacío.");
  });

  it("acepta hasta 120 caracteres y rechaza más (el tope del backend, ya sin espacios de los costados)", () => {
    expect(PRICING_FEATURE_LABEL_MAX_LENGTH).toBe(120);
    expect(pricingFeatureLabelError("a".repeat(120))).toBeUndefined();
    expect(pricingFeatureLabelError(` ${"a".repeat(120)} `)).toBeUndefined();
    expect(pricingFeatureLabelError("a".repeat(121))).toBe("No puede superar los 120 caracteres.");
  });
});

describe("moveFeatureCode", () => {
  const codes = ["A", "B", "C"];

  it("sube un lugar y devuelve el catálogo entero en el orden nuevo", () => {
    expect(moveFeatureCode(codes, "B", -1)).toEqual(["B", "A", "C"]);
  });

  it("baja un lugar", () => {
    expect(moveFeatureCode(codes, "B", 1)).toEqual(["A", "C", "B"]);
  });

  it("no toca la lista que recibe", () => {
    moveFeatureCode(codes, "C", -1);
    expect(codes).toEqual(["A", "B", "C"]);
  });

  it("devuelve null si no se puede: la primera no sube, la última no baja, un código que no está", () => {
    expect(moveFeatureCode(codes, "A", -1)).toBeNull();
    expect(moveFeatureCode(codes, "C", 1)).toBeNull();
    expect(moveFeatureCode(codes, "Z", 1)).toBeNull();
  });
});

describe("removedFromPlansMessage", () => {
  it("dice de cuántos planes se quitó", () => {
    expect(removedFromPlansMessage("Reportes", 3)).toBe("«Reportes» se eliminó y se quitó de 3 planes.");
    expect(removedFromPlansMessage("Reportes", 1)).toBe("«Reportes» se eliminó y se quitó de 1 plan.");
  });

  it("si ningún plan la tenía, lo dice", () => {
    expect(removedFromPlansMessage("Reportes", 0)).toBe("«Reportes» se eliminó. Ningún plan la tenía.");
  });
});
