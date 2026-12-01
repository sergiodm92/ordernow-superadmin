import { describe, expect, it } from "vitest";
import {
  COUNTER_VISIBLE_FROM,
  SUPPORT_MESSAGE_MAX_CODE_POINTS,
  clampToCodePoints,
  countCodePoints,
} from "@/modules/support-chat/utils/codePoints";

describe("countCodePoints", () => {
  it("cuenta cada emoji como UNO, no como dos unidades UTF-16", () => {
    expect("😀".length).toBe(2);
    expect(countCodePoints("😀")).toBe(1);
    expect(countCodePoints("hola 😀🎉")).toBe(7);
  });

  it("los acentos y la ñ cuentan uno", () => {
    expect(countCodePoints("¿Cómo está el año?")).toBe(18);
  });

  it("un texto vacío son cero", () => {
    expect(countCodePoints("")).toBe(0);
  });
});

describe("clampToCodePoints", () => {
  it("no toca un texto dentro del límite", () => {
    expect(clampToCodePoints("hola", 10)).toBe("hola");
  });

  it("corta en puntos de código y nunca parte un emoji por la mitad", () => {
    const text = "ab😀cd";
    expect(clampToCodePoints(text, 3)).toBe("ab😀");
    expect(clampToCodePoints(text, 2)).toBe("ab");
  });

  it("por defecto el límite es el del backend: 4000", () => {
    expect(countCodePoints(clampToCodePoints("😀".repeat(4100)))).toBe(SUPPORT_MESSAGE_MAX_CODE_POINTS);
  });

  it("el contador aparece antes de llegar al tope", () => {
    expect(COUNTER_VISIBLE_FROM).toBeLessThan(SUPPORT_MESSAGE_MAX_CODE_POINTS);
  });
});
