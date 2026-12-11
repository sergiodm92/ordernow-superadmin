import { describe, expect, it } from "vitest";
import {
  NO_SUPPORT,
  SUPPORT_CHOICES,
  SUPPORT_LEVELS,
  fromSupportChoice,
  supportLabel,
  toSupportChoice,
} from "@/modules/admin/utils/planContent";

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
