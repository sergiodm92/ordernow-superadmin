import { describe, expect, it } from "vitest";
import {
  NO_SUPPORT,
  PRICING_FEATURES,
  SUPPORT_CHOICES,
  SUPPORT_LEVELS,
  fromSupportChoice,
  pricingFeatureLabel,
  supportLabel,
  toSupportChoice,
} from "@/modules/admin/utils/planContent";

describe("las funciones de la página de precios", () => {
  it("son las nueve del backend, en el orden en que las lee la página", () => {
    expect(PRICING_FEATURES).toEqual([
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
  });

  it("cada una tiene el rótulo acordado", () => {
    expect(PRICING_FEATURES.map(pricingFeatureLabel)).toEqual([
      "Carta online con QR",
      "Cocina y caja en tiempo real",
      "Salón y mesas con pedidos por mesa",
      "Extras y opciones en cada plato",
      "Promociones y descuentos",
      "Pagos online a tu propia cuenta",
      "Carta con el estilo de tu negocio y filtro de alérgenos",
      "Cuentas, favoritos y seguimiento para tus clientes",
      "Cada comensal paga su parte desde la mesa",
    ]);
  });
});

describe("el soporte", () => {
  it("tiene tres niveles, del que menos acompaña al que más", () => {
    expect(SUPPORT_LEVELS).toEqual(["GUIDE", "SESSION", "SESSION_FOLLOW_UP"]);
  });

  it("el select ofrece 'Sin soporte' primero y los tres niveles con su rótulo", () => {
    expect(SUPPORT_CHOICES).toEqual([
      { value: NO_SUPPORT, label: "Sin soporte" },
      { value: "GUIDE", label: "Guía paso a paso" },
      { value: "SESSION", label: "Sesión para cargar la carta" },
      { value: "SESSION_FOLLOW_UP", label: "Sesión y seguimiento" },
    ]);
  });

  it("null (sin soporte) es 'Sin soporte' en el select y vuelve a null al guardar", () => {
    expect(toSupportChoice(null)).toBe(NO_SUPPORT);
    expect(toSupportChoice(undefined)).toBe(NO_SUPPORT);
    expect(fromSupportChoice(NO_SUPPORT)).toBeNull();
  });

  it("un nivel pasa tal cual en los dos sentidos", () => {
    for (const level of SUPPORT_LEVELS) {
      expect(toSupportChoice(level)).toBe(level);
      expect(fromSupportChoice(level)).toBe(level);
    }
  });

  it("supportLabel pone el rótulo del nivel, o 'Sin soporte'", () => {
    expect(supportLabel("SESSION_FOLLOW_UP")).toBe("Sesión y seguimiento");
    expect(supportLabel(null)).toBe("Sin soporte");
    expect(supportLabel(undefined)).toBe("Sin soporte");
  });
});
