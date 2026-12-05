import { describe, expect, it } from "vitest";
import {
  addMonths,
  dayNotAfterToday,
  daysBetween,
  endOfDayExclusive,
  paidAtInstant,
  parseDateInput,
  startOfDayInstant,
  toDateInputValue,
} from "@/modules/billing/utils/billingDates";

// Local time on purpose: the inputs are days in the browser's zone.
const now = new Date(2026, 11, 4, 18, 30);

describe("toDateInputValue y parseDateInput", () => {
  it("ida y vuelta de un día, con ceros a la izquierda", () => {
    expect(toDateInputValue(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(parseDateInput("2026-01-05")).toEqual(new Date(2026, 0, 5));
  });

  it.each(["", "2026-1-5", "05/01/2026", "2026-02-30", "2026-13-01", "abcd-ef-gh", "2026-00-10"])("rechaza %j", (text) => {
    expect(parseDateInput(text)).toBeNull();
  });
});

describe("instantes de los formularios", () => {
  it("un período que empieza HOY empieza ahora; uno de otro día, a las 0:00 de ese día", () => {
    expect(startOfDayInstant(new Date(2026, 11, 4), now)).toBe(now);
    expect(startOfDayInstant(new Date(2026, 11, 20), now)).toEqual(new Date(2026, 11, 20));
  });

  it("el dinero que llegó hoy llegó ahora; el de un día pasado, al mediodía de ese día", () => {
    expect(paidAtInstant(new Date(2026, 11, 4), now)).toBe(now);
    expect(paidAtInstant(new Date(2026, 11, 1), now)).toEqual(new Date(2026, 11, 1, 12));
  });

  it("'hasta el 31/12' incluye el 31: el fin del backend es el comienzo del día siguiente", () => {
    expect(endOfDayExclusive(new Date(2026, 11, 31))).toEqual(new Date(2027, 0, 1));
  });

  it("daysBetween cuenta días con signo", () => {
    expect(daysBetween(new Date(2026, 11, 1), new Date(2026, 11, 4))).toBe(3);
    expect(daysBetween(new Date(2026, 11, 4), new Date(2026, 11, 1))).toBe(-3);
  });

  it("addMonths conserva el día o lo lleva al último del mes más corto", () => {
    expect(addMonths(new Date(2026, 7, 31), 1)).toEqual(new Date(2026, 8, 30));
    expect(addMonths(new Date(2026, 11, 4), 3)).toEqual(new Date(2027, 2, 4));
  });
});

describe("dayNotAfterToday", () => {
  const today = new Date(2026, 11, 5, 18, 0);

  it("el día (en la zona del navegador) en que el restaurante mandó el comprobante", () => {
    expect(dayNotAfterToday(new Date(2026, 11, 3, 10, 0).toISOString(), today)).toBe("2026-12-03");
  });

  it("nunca después de hoy (un reloj adelantado), y vacío sin una fecha válida", () => {
    expect(dayNotAfterToday(new Date(2026, 11, 6, 1, 0).toISOString(), today)).toBe("2026-12-05");
    expect(dayNotAfterToday("no es una fecha", today)).toBe("");
    expect(dayNotAfterToday(null, today)).toBe("");
  });
});
