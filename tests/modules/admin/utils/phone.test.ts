import { describe, expect, it } from "vitest";
import {
  isValidEstablishmentPhone,
  isValidUserPhone,
  sanitizeEstablishmentPhone,
} from "@/modules/admin/utils/phone";

describe("sanitizeEstablishmentPhone", () => {
  it.each([
    ["+54 221 456-7890", "+54221456-7890"],
    ["(221) 456-7890", "221456-7890"],
    ["221.456.7890", "2214567890"],
    ["+54-221-4567890", "+54-221-4567890"],
  ])("%s -> %s", (raw, expected) => {
    expect(sanitizeEstablishmentPhone(raw)).toBe(expected);
  });
});

describe("isValidEstablishmentPhone (la regla del PUT /establishments/{id}: ^\\+?[0-9-]+$, máximo 15)", () => {
  it.each([
    ["+54 221 456-7890", true],
    ["(221) 456 7890", true],
    ["2214567890", true],
    ["+54-221-4567890", true],
    ["221 4567 890 123456", false],
    ["221 4567 890 12345", true],
    ["abc", false],
    ["221-ext 5", false],
    ["54+221", false],
    ["", false],
  ])("%s -> %s", (raw, expected) => {
    expect(isValidEstablishmentPhone(raw)).toBe(expected);
  });

  it("lo que acepta, ya saneado, pasa la regla del backend", () => {
    for (const raw of ["+54 221 456-7890", "(221) 456 7890", "011 5555 1234"]) {
      expect(isValidEstablishmentPhone(raw)).toBe(true);
      const sent = sanitizeEstablishmentPhone(raw);
      expect(sent.length).toBeLessThanOrEqual(15);
      expect(sent).toMatch(/^\+?[0-9-]+$/);
    }
  });
});

describe("isValidUserPhone (la regla del backend: hasta 20, empieza con número o +)", () => {
  it.each([
    ["", true],
    ["+54 11 5555-1234", true],
    ["(011) 5555.1234", false],
    ["011 5555.1234", true],
    ["abc", false],
    ["+54 11 5555-1234 interno 22", false],
  ])("%s -> %s", (raw, expected) => {
    expect(isValidUserPhone(raw)).toBe(expected);
  });
});
