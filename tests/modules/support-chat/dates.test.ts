import { describe, expect, it } from "vitest";
import { dayKey, dayLabel, inboxTimeLabel, timeLabel } from "@/modules/support-chat/utils/dates";

// Local dates (not UTC strings): the labels are in the viewer's timezone, so the tests build them the same way.
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const NOW = new Date(2026, 11, 1, 15, 30); // 1 December 2026, 15:30

describe("timeLabel", () => {
  it("HH:mm de 24 h, con cero a la izquierda", () => {
    expect(timeLabel(at(2026, 12, 1, 9, 5))).toBe("09:05");
    expect(timeLabel(at(2026, 12, 1, 18, 20))).toBe("18:20");
    expect(timeLabel(at(2026, 12, 1, 0, 7))).toBe("00:07");
  });

  it("una fecha inválida no rompe: queda vacía", () => {
    expect(timeLabel("no es una fecha")).toBe("");
  });
});

describe("dayLabel", () => {
  it("Hoy y Ayer", () => {
    expect(dayLabel(at(2026, 12, 1, 0, 1), NOW)).toBe("Hoy");
    expect(dayLabel(at(2026, 11, 30, 23, 59), NOW)).toBe("Ayer");
  });

  it("del mismo año: día de la semana, número y mes en español", () => {
    expect(dayLabel(at(2026, 11, 28), NOW)).toBe("sábado 28 de noviembre");
    expect(dayLabel(at(2026, 3, 2), NOW)).toBe("lunes 2 de marzo");
  });

  it("de otro año: día, mes y año", () => {
    expect(dayLabel(at(2025, 12, 31), NOW)).toBe("31 de diciembre de 2025");
  });

  it("un reloj del servidor adelantado no produce un día futuro: es Hoy", () => {
    expect(dayLabel(at(2026, 12, 2, 0, 0), NOW)).toBe("Hoy");
  });

  it("cuenta días del calendario, no bloques de 24 h (la medianoche cambia el día)", () => {
    const justAfterMidnight = new Date(2026, 11, 1, 0, 10);
    expect(dayLabel(at(2026, 11, 30, 23, 50), justAfterMidnight)).toBe("Ayer");
  });
});

describe("dayKey", () => {
  it("dos horas del mismo día local comparten clave, y la medianoche la cambia", () => {
    expect(dayKey(at(2026, 12, 1, 0, 5))).toBe(dayKey(at(2026, 12, 1, 23, 55)));
    expect(dayKey(at(2026, 12, 1, 23, 55))).not.toBe(dayKey(at(2026, 12, 2, 0, 5)));
  });
});

describe("inboxTimeLabel", () => {
  it("hoy la hora, ayer 'Ayer', antes dd/mm/yyyy", () => {
    expect(inboxTimeLabel(at(2026, 12, 1, 11, 43), NOW)).toBe("11:43");
    expect(inboxTimeLabel(at(2026, 11, 30, 18, 20), NOW)).toBe("Ayer");
    expect(inboxTimeLabel(at(2026, 11, 28, 9, 5), NOW)).toBe("28/11/2026");
  });

  it("sin mensajes no hay hora", () => {
    expect(inboxTimeLabel(null, NOW)).toBe("");
  });
});
