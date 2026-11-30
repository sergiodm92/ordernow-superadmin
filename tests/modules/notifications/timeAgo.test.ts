import { describe, expect, it } from "vitest";
import { timeAgo } from "@/modules/notifications/utils/timeAgo";

const NOW = new Date("2026-06-15T12:00:00.000Z");
const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000).toISOString();

describe("timeAgo", () => {
  it.each([
    [5, "Ahora mismo"],
    [59, "Ahora mismo"],
    [60, "hace 1 min"],
    [59 * 60, "hace 59 min"],
    [60 * 60, "hace 1 h"],
    [23 * 3600, "hace 23 h"],
    [24 * 3600, "hace 1 d"],
    [6 * 24 * 3600, "hace 6 d"],
  ])("hace %s segundos: %s", (seconds, expected) => {
    expect(timeAgo(ago(seconds), NOW)).toBe(expected);
  });

  it("a partir de una semana muestra la fecha en formato argentino", () => {
    expect(timeAgo("2026-06-01T12:00:00.000Z", NOW)).toBe("1/6/2026");
  });

  it("una fecha inválida no rompe: devuelve vacío", () => {
    expect(timeAgo("no-es-una-fecha", NOW)).toBe("");
  });

  it("no usa inglés", () => {
    for (const seconds of [10, 120, 7200, 200_000]) {
      expect(timeAgo(ago(seconds), NOW)).not.toMatch(/just now|ago/i);
    }
  });
});
