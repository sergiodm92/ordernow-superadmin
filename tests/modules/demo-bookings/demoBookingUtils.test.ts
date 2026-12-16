import { describe, expect, it } from "vitest";
import {
  dayProblem,
  nextWindow,
  sameWindows,
  slotsOf,
  slotsOfDay,
  sortedWindows,
} from "@/modules/demo-bookings/utils/availabilityEditor";
import {
  confirmationHref,
  formatDemoWhen,
  hourLabel,
  isPast,
  upcomingDemosWords,
  whatsappHref,
} from "@/modules/demo-bookings/utils/demoBookingLabels";

describe("las franjas de un día en el editor", () => {
  it("dice qué está mal en un día: una franja que no termina después de empezar y franjas que se pisan", () => {
    expect(dayProblem([{ startHour: 10, endHour: 10 }])).toMatch(/terminar después de empezar/);
    expect(
      dayProblem([
        { startHour: 9, endHour: 12 },
        { startHour: 11, endHour: 14 },
      ])
    ).toMatch(/se pisan/);
    expect(
      dayProblem([
        { startHour: 9, endHour: 12 },
        { startHour: 12, endHour: 14 },
      ])
    ).toBeNull();
    expect(dayProblem([])).toBeNull();
  });

  it("cuenta un turno por hora, de una franja y de un día", () => {
    expect(slotsOf({ startHour: 9, endHour: 12 })).toBe(3);
    expect(
      slotsOfDay([
        { startHour: 9, endHour: 12 },
        { startHour: 14, endHour: 16 },
      ])
    ).toBe(5);
    expect(slotsOfDay([])).toBe(0);
  });

  it("propone la franja siguiente: una mañana en un día vacío, o después de la última, hasta el máximo del día", () => {
    expect(nextWindow([], 4)).toEqual({ startHour: 9, endHour: 13 });
    expect(nextWindow([{ startHour: 9, endHour: 12 }], 4)).toEqual({ startHour: 13, endHour: 17 });
    expect(nextWindow([{ startHour: 20, endHour: 23 }], 4)).toEqual({ startHour: 23, endHour: 24 });
    expect(nextWindow([{ startHour: 20, endHour: 24 }], 4)).toBeNull();
    // Con el máximo de franjas del día no ofrece otra
    expect(nextWindow([{ startHour: 1, endHour: 2 }, { startHour: 3, endHour: 4 }], 2)).toBeNull();
  });

  it("ordena las franjas y las compara sin mirar el orden", () => {
    const a = [
      { startHour: 14, endHour: 18 },
      { startHour: 9, endHour: 12 },
    ];
    expect(sortedWindows(a)).toEqual([
      { startHour: 9, endHour: 12 },
      { startHour: 14, endHour: 18 },
    ]);
    expect(sameWindows(a, [...a].reverse())).toBe(true);
    expect(sameWindows(a, [{ startHour: 9, endHour: 12 }])).toBe(false);
    expect(sameWindows([], [])).toBe(true);
  });
});

describe("las etiquetas de las demos", () => {
  it("muestra el día y la hora en hora de Argentina, estés donde estés", () => {
    expect(formatDemoWhen("2026-12-15T13:00:00.000Z")).toContain("10:00");
    expect(formatDemoWhen("2026-12-15T13:00:00.000Z")).toContain("15/12/2026");
    expect(hourLabel(9)).toBe("09:00");
    expect(hourLabel(24)).toBe("24:00");
  });

  it("arma el mail de confirmación a quien agendó, con la hora de Argentina en el asunto", () => {
    const href = confirmationHref({ email: "ana@example.com", startsAt: "2026-12-15T13:00:00.000Z" });

    expect(href.startsWith("mailto:ana@example.com?subject=")).toBe(true);
    expect(decodeURIComponent(href)).toContain("10:00");
    expect(decodeURIComponent(href)).toContain("hora de Argentina");
  });

  it("arma el link de WhatsApp solo con un teléfono que alcance", () => {
    expect(whatsappHref("+54 11 5555-1234")).toBe("https://wa.me/541155551234");
    expect(whatsappHref("12345")).toBeNull();
    expect(whatsappHref(null)).toBeNull();
  });

  it("sabe si la hora de una demo ya empezó", () => {
    const booking = { startsAt: "2026-12-15T13:00:00.000Z" };

    expect(isPast(booking, new Date("2026-12-15T13:00:01.000Z"))).toBe(true);
    expect(isPast(booking, new Date("2026-12-15T12:59:00.000Z"))).toBe(false);
  });

  it("dice las demos por dar en singular y plural", () => {
    expect(upcomingDemosWords(1)).toBe("1 demo por dar");
    expect(upcomingDemosWords(3)).toBe("3 demos por dar");
  });
});
