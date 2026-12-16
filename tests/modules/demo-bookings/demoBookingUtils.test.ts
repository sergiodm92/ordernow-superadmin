import { describe, expect, it } from "vitest";
import {
  MAX_WINDOWS,
  countWindows,
  dayProblem,
  emptyWeek,
  nextWindow,
  sameWeek,
  slotsOf,
  toWeekEditor,
  toWindows,
  weekProblem,
} from "@/modules/demo-bookings/utils/availabilityEditor";
import {
  WEEKDAYS,
  confirmationHref,
  formatDemoWhen,
  hourLabel,
  isPast,
  upcomingDemosWords,
  whatsappHref,
} from "@/modules/demo-bookings/utils/demoBookingLabels";

const dayLabel = (weekday: number) => WEEKDAYS.find((day) => day.weekday === weekday)?.label ?? "";

describe("la disponibilidad en el editor", () => {
  it("pasa la lista del backend a una semana, cada día con lo más temprano primero", () => {
    const week = toWeekEditor([
      { weekday: 1, startHour: 14, endHour: 18 },
      { weekday: 1, startHour: 9, endHour: 12 },
      { weekday: 3, startHour: 10, endHour: 13 },
    ]);

    expect(week[1]).toEqual([
      { startHour: 9, endHour: 12 },
      { startHour: 14, endHour: 18 },
    ]);
    expect(week[2]).toEqual([]);
    expect(week[3]).toEqual([{ startHour: 10, endHour: 13 }]);
  });

  it("vuelve a la lista plana, de lunes a domingo y ordenada", () => {
    const week = emptyWeek();
    week[3] = [{ startHour: 10, endHour: 13 }];
    week[1] = [
      { startHour: 14, endHour: 18 },
      { startHour: 9, endHour: 12 },
    ];

    expect(toWindows(week)).toEqual([
      { weekday: 1, startHour: 9, endHour: 12 },
      { weekday: 1, startHour: 14, endHour: 18 },
      { weekday: 3, startHour: 10, endHour: 13 },
    ]);
    expect(countWindows(week)).toBe(3);
  });

  it("compara semanas sin mirar el orden dentro de un día", () => {
    const a = toWeekEditor([
      { weekday: 1, startHour: 9, endHour: 12 },
      { weekday: 1, startHour: 14, endHour: 18 },
    ]);
    const b = emptyWeek();
    b[1] = [
      { startHour: 14, endHour: 18 },
      { startHour: 9, endHour: 12 },
    ];

    expect(sameWeek(a, b)).toBe(true);
    b[1][0] = { startHour: 14, endHour: 19 };
    expect(sameWeek(a, b)).toBe(false);
  });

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

  it("nombra el día en el primer problema de la semana y frena pasar de 28 franjas", () => {
    const week = emptyWeek();
    week[2] = [{ startHour: 9, endHour: 9 }];
    expect(weekProblem(week, dayLabel)).toMatch(/^Martes: /);

    const full = emptyWeek();
    for (let weekday = 1; weekday <= 7; weekday += 1) {
      full[weekday] = [
        { startHour: 0, endHour: 1 },
        { startHour: 2, endHour: 3 },
        { startHour: 4, endHour: 5 },
        { startHour: 6, endHour: 7 },
        { startHour: 8, endHour: 9 },
      ];
    }
    expect(countWindows(full)).toBeGreaterThan(MAX_WINDOWS);
    expect(weekProblem(full, dayLabel)).toMatch(/28 franjas/);
    expect(weekProblem(emptyWeek(), dayLabel)).toBeNull();
  });

  it("cuenta un turno por hora", () => {
    expect(slotsOf({ startHour: 9, endHour: 12 })).toBe(3);
  });

  it("propone la franja siguiente: una mañana en un día vacío, o después de la última", () => {
    expect(nextWindow([])).toEqual({ startHour: 9, endHour: 13 });
    expect(nextWindow([{ startHour: 9, endHour: 12 }])).toEqual({ startHour: 13, endHour: 17 });
    expect(nextWindow([{ startHour: 20, endHour: 23 }])).toEqual({ startHour: 23, endHour: 24 });
    expect(nextWindow([{ startHour: 20, endHour: 24 }])).toBeNull();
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
