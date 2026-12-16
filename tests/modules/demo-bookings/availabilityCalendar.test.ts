import { describe, expect, it } from "vitest";
import {
  availabilityTotals,
  buildMonthGrid,
  commonWindows,
  groupByDate,
  hoursSummary,
  isSelectable,
  longDayLabel,
  monthKeyOf,
  monthTitle,
  monthsBetween,
  selectableDatesInMonth,
  shiftMonth,
  shortDayLabel,
  weekdayOf,
} from "@/modules/demo-bookings/utils/availabilityCalendar";

describe("el calendario de la disponibilidad", () => {
  it("lee el día de la semana de una fecha, de lunes (1) a domingo (7)", () => {
    expect(weekdayOf("2026-12-14")).toBe(1);
    expect(weekdayOf("2026-12-15")).toBe(2);
    expect(weekdayOf("2026-12-20")).toBe(7);
  });

  it("mueve un mes por meses, cruzando el año", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-12", 6)).toBe("2027-06");
    expect(monthKeyOf("2026-12-15")).toBe("2026-12");
  });

  it("lista los meses entre hoy y el último día, los dos incluidos (seis meses después son siete meses)", () => {
    expect(monthsBetween("2026-12-15", "2027-06-15")).toEqual(["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"]);
    expect(monthsBetween("2026-12-15", "2026-12-31")).toEqual(["2026-12"]);
  });

  it("arma las semanas de un mes de lunes a domingo, con celdas vacías antes del 1 y después del último día", () => {
    const weeks = buildMonthGrid("2026-12"); // 1 de diciembre de 2026 es martes
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0][0]).toEqual({ date: null, day: null });
    expect(weeks[0][1]).toEqual({ date: "2026-12-01", day: 1 });
    expect(weeks.flat().filter((cell) => cell.date !== null)).toHaveLength(31);
    expect(weeks[weeks.length - 1].some((cell) => cell.date === "2026-12-31")).toBe(true);
  });

  it("un mes que empieza en lunes no lleva celdas vacías delante", () => {
    expect(buildMonthGrid("2026-06")[0][0]).toEqual({ date: "2026-06-01", day: 1 });
  });

  it("solo se pueden abrir los días de hoy al último día que acepta el backend", () => {
    expect(isSelectable("2026-12-14", "2026-12-15", "2027-06-15")).toBe(false);
    expect(isSelectable("2026-12-15", "2026-12-15", "2027-06-15")).toBe(true);
    expect(isSelectable("2027-06-15", "2026-12-15", "2027-06-15")).toBe(true);
    expect(isSelectable("2027-06-16", "2026-12-15", "2027-06-15")).toBe(false);
  });

  it("elige los días abribles de un mes, o los de un día de la semana (los martes que quedan desde hoy)", () => {
    const all = selectableDatesInMonth("2026-12", "2026-12-15", "2027-06-15");
    expect(all).toHaveLength(17); // del 15 al 31
    expect(all[0]).toBe("2026-12-15");
    expect(selectableDatesInMonth("2026-12", "2026-12-15", "2027-06-15", 2)).toEqual(["2026-12-15", "2026-12-22", "2026-12-29"]);
    // El último mes llega solo hasta el 15
    expect(selectableDatesInMonth("2027-06", "2026-12-15", "2027-06-15")).toHaveLength(15);
  });

  it("agrupa las franjas del backend por día, la más temprana primero", () => {
    const byDate = groupByDate([
      { date: "2026-12-17", startHour: 14, endHour: 18 },
      { date: "2026-12-17", startHour: 9, endHour: 12 },
      { date: "2026-12-18", startHour: 10, endHour: 13 },
    ]);

    expect(byDate["2026-12-17"]).toEqual([
      { startHour: 9, endHour: 12 },
      { startHour: 14, endHour: 18 },
    ]);
    expect(byDate["2026-12-19"]).toBeUndefined();
  });

  it("dice las horas que comparten los días elegidos, o nada cuando son distintas", () => {
    const byDate = groupByDate([
      { date: "2026-12-17", startHour: 9, endHour: 12 },
      { date: "2026-12-18", startHour: 9, endHour: 12 },
      { date: "2026-12-19", startHour: 10, endHour: 13 },
    ]);

    expect(commonWindows(byDate, ["2026-12-17", "2026-12-18"])).toEqual([{ startHour: 9, endHour: 12 }]);
    expect(commonWindows(byDate, ["2026-12-17", "2026-12-19"])).toBeNull();
    // Dos días cerrados comparten "ninguna franja"
    expect(commonWindows(byDate, ["2026-12-20", "2026-12-21"])).toEqual([]);
    expect(commonWindows(byDate, [])).toBeNull();
  });

  it("resume las horas de un día en lo que cabe en una celda", () => {
    expect(hoursSummary([])).toBe("");
    expect(hoursSummary([{ startHour: 9, endHour: 18 }])).toBe("9–18");
    expect(
      hoursSummary([
        { startHour: 14, endHour: 18 },
        { startHour: 9, endHour: 12 },
      ])
    ).toBe("9–12 +1");
  });

  it("cuenta los días abiertos y las demos que dan", () => {
    const byDate = groupByDate([
      { date: "2026-12-17", startHour: 9, endHour: 12 },
      { date: "2026-12-18", startHour: 10, endHour: 12 },
    ]);

    expect(availabilityTotals(byDate)).toEqual({ days: 2, demos: 5 });
    expect(availabilityTotals({})).toEqual({ days: 0, demos: 0 });
  });

  it("escribe el mes y el día en castellano", () => {
    expect(monthTitle("2026-12")).toBe("Diciembre 2026");
    expect(longDayLabel("2026-12-15")).toBe("martes, 15 de diciembre de 2026");
    expect(shortDayLabel("2027-06-15")).toBe("15/06/2027");
  });
});
