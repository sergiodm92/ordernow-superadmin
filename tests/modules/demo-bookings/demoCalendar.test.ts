import { describe, expect, it } from "vitest";
import {
  argentinaNow,
  bookedOutsideWindows,
  dayAgenda,
  demosWords,
  freeHoursOf,
  freeHoursWords,
  groupBookingsByDate,
  openHoursOf,
  reservedDemosWords,
  reservedWords,
} from "@/modules/demo-bookings/utils/demoCalendar";
import { makeCalendarBooking } from "../../helpers/demoBookings";

const booking = (hour: number, id = hour, date = "2026-12-24") => makeCalendarBooking({ id, date, startHour: hour });
/** Monday 14/12/2026, 08:00 in Argentina: before every hour of the days tested below. */
const EARLY = { date: "2026-12-14", hour: 8 };

describe("groupBookingsByDate", () => {
  it("agrupa las demos por día y deja cada día con la más temprana primero", () => {
    const grouped = groupBookingsByDate([booking(15, 3), booking(11, 2), booking(9, 4, "2026-12-26")]);

    expect(Object.keys(grouped).sort()).toEqual(["2026-12-24", "2026-12-26"]);
    expect(grouped["2026-12-24"].map((item) => item.startHour)).toEqual([11, 15]);
  });

  it("sin demos no hay días", () => {
    expect(groupBookingsByDate([])).toEqual({});
  });
});

describe("openHoursOf / bookedOutsideWindows", () => {
  it("cada hora dentro de una franja es una hora abierta (el fin no cuenta)", () => {
    expect(Array.from(openHoursOf([{ startHour: 9, endHour: 11 }, { startHour: 14, endHour: 15 }])).sort((a, b) => a - b)).toEqual([9, 10, 14]);
  });

  it("separa las demos cuya hora ninguna franja da", () => {
    const outside = bookedOutsideWindows([{ startHour: 9, endHour: 12 }], [booking(10), booking(12), booking(15)]);

    expect(outside.map((item) => item.startHour)).toEqual([12, 15]);
  });
});

describe("dayAgenda", () => {
  it("arma el día hora por hora: la demo donde está y libre donde el equipo da una hora", () => {
    const rows = dayAgenda("2026-12-24", [{ startHour: 9, endHour: 13 }], [booking(11)], EARLY);

    expect(rows.map((row) => `${row.kind}:${row.kind === "closed" ? row.fromHour : row.hour}`)).toEqual(["free:9", "free:10", "booking:11", "free:12"]);
    expect(rows.every((row) => row.kind !== "free" || !row.past)).toBe(true);
  });

  it("junta en una sola línea las horas que nadie da entre dos franjas", () => {
    const rows = dayAgenda("2026-12-24", [{ startHour: 9, endHour: 11 }, { startHour: 14, endHour: 16 }], [], EARLY);

    expect(rows.filter((row) => row.kind === "closed")).toEqual([{ kind: "closed", fromHour: 11, toHour: 14 }]);
    expect(rows).toHaveLength(5);
  });

  it("una demo fuera de toda franja se marca, y el día se estira hasta ella", () => {
    const rows = dayAgenda("2026-12-24", [{ startHour: 9, endHour: 12 }], [booking(15)], EARLY);

    expect(rows.at(-1)).toMatchObject({ kind: "booking", hour: 15, outside: true });
    expect(rows.at(-2)).toEqual({ kind: "closed", fromHour: 12, toHour: 15 });
  });

  it("una demo dentro de una franja no está fuera", () => {
    const rows = dayAgenda("2026-12-24", [{ startHour: 9, endHour: 12 }], [booking(10)], EARLY);

    expect(rows.find((row) => row.kind === "booking")).toMatchObject({ outside: false });
  });

  it("las horas libres que ya empezaron hoy están pasadas, y las de días anteriores también", () => {
    const windows = [{ startHour: 9, endHour: 13 }];

    const today = dayAgenda("2026-12-24", windows, [], { date: "2026-12-24", hour: 10 });
    expect(today.map((row) => (row.kind === "free" ? row.past : null))).toEqual([true, true, false, false]);

    const earlier = dayAgenda("2026-12-24", windows, [], { date: "2026-12-25", hour: 0 });
    expect(earlier.every((row) => row.kind === "free" && row.past)).toBe(true);
  });

  it("un día sin franjas ni demos no tiene horas", () => {
    expect(dayAgenda("2026-12-24", [], [], EARLY)).toEqual([]);
  });

  it("un día cerrado que aún tiene una demo la muestra sola", () => {
    expect(dayAgenda("2026-12-24", [], [booking(11)], EARLY)).toEqual([{ kind: "booking", hour: 11, booking: booking(11), outside: true }]);
  });
});

describe("freeHoursOf", () => {
  it("cuenta solo las horas libres que todavía se pueden agendar", () => {
    const rows = dayAgenda("2026-12-24", [{ startHour: 9, endHour: 14 }], [booking(11)], { date: "2026-12-24", hour: 9 });

    // 9 ya empezó, 11 está reservada: quedan 10, 12 y 13
    expect(freeHoursOf(rows)).toBe(3);
  });
});

describe("argentinaNow", () => {
  it("lee el reloj de Argentina, también cuando en UTC ya es otro día", () => {
    expect(argentinaNow(new Date("2026-12-24T14:00:00.000Z"))).toEqual({ date: "2026-12-24", hour: 11 });
    expect(argentinaNow(new Date("2026-12-26T02:00:00.000Z"))).toEqual({ date: "2026-12-25", hour: 23 });
    expect(argentinaNow(new Date("2026-12-26T03:00:00.000Z"))).toEqual({ date: "2026-12-26", hour: 0 });
  });
});

describe("las palabras", () => {
  it("van en singular y en plural", () => {
    expect(demosWords(1)).toBe("1 demo");
    expect(demosWords(3)).toBe("3 demos");
    expect(reservedWords(1)).toBe("1 reservada");
    expect(reservedWords(2)).toBe("2 reservadas");
    expect(reservedDemosWords(1)).toBe("1 demo reservada");
    expect(reservedDemosWords(2)).toBe("2 demos reservadas");
    expect(freeHoursWords(1)).toBe("1 hora libre");
    expect(freeHoursWords(0)).toBe("0 horas libres");
  });
});
