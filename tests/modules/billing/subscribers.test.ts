import { describe, expect, it } from "vitest";
import {
  countByStanding,
  daysUntil,
  EMPTY_SUBSCRIBERS_FILTERS,
  filterSubscribers,
  hasActiveSubscribersFilters,
  nextDateOf,
  relativeDaysLabel,
  sortSubscribers,
  standingHelp,
  standingLabel,
  standingOf,
  standingTone,
  SUBSCRIBER_STANDINGS,
} from "@/modules/billing/utils/subscribers";
import { makeSubscriber, makeUnpaidSubscriber } from "../../helpers/billing";

const NOW = new Date("2026-12-05T12:00:00.000Z");

describe("standingOf", () => {
  it.each([
    [{ state: "ACTIVE", lockedReason: null }, "PAID"],
    [{ state: "GRACE", lockedReason: null }, "GRACE"],
    [{ state: "ENDING", lockedReason: null }, "LEAVING"],
    [{ state: "BONIFIED", lockedReason: null }, "BONIFIED"],
    [{ state: "LOCKED", lockedReason: "UNPAID" }, "UNPAID"],
    [{ state: "LOCKED", lockedReason: "CANCELLED" }, "CANCELLED"],
    [{ state: "LOCKED", lockedReason: "NO_PLAN" }, "NO_PLAN"],
    [{ state: "LOCKED", lockedReason: null }, "NO_PLAN"],
  ] as const)("%j es %s", (input, expected) => {
    expect(standingOf(input)).toBe(expected);
  });

  it("an ACTIVE restaurant on the FREE plan is its own standing, not 'PAID': it pays nothing", () => {
    expect(standingOf({ state: "ACTIVE", lockedReason: null, source: "FREE_PLAN" })).toBe("FREE_PLAN");
    expect(standingOf({ state: "ACTIVE", lockedReason: null, source: "MANUAL_PAYMENT" })).toBe("PAID");
    expect(standingOf({ state: "ACTIVE", lockedReason: null, source: "GRANT" })).toBe("PAID");
  });

  it("the Free plan standing reads 'Plan Free', neutral, and says it is not locked", () => {
    expect(standingLabel("FREE_PLAN")).toBe("Plan Free");
    expect(standingTone("FREE_PLAN")).toBe("neutral");
    expect(standingHelp("FREE_PLAN")).toMatch(/tampoco está bloqueado/);
  });

  it("un estado que el panel no conoce no se da por «al día»", () => {
    expect(standingOf({ state: "SUSPENDED" as never, lockedReason: null })).toBe("UNKNOWN");
  });
});

describe("filterSubscribers", () => {
  const parrilla = makeSubscriber({ establishmentId: 1, establishmentName: "La Parrilla", ownerName: "Juan Pérez", ownerEmail: "juan@laparrilla.com" });
  const cantina = makeUnpaidSubscriber({ establishmentId: 2, establishmentName: "La Cantina", ownerName: "Ana Gómez", ownerEmail: "ana@cantina.com", pendingClaim: true });
  const fogon = makeSubscriber({ establishmentId: 3, establishmentName: "El Fogón", state: "GRACE", planType: "BASIC", ownerName: "Luis Díaz", ownerEmail: "luis@fogon.com" });
  const all = [parrilla, cantina, fogon];
  const ids = (rows: typeof all) => rows.map((row) => row.establishmentId);

  it("sin filtros devuelve todos", () => {
    expect(filterSubscribers(all, EMPTY_SUBSCRIBERS_FILTERS)).toHaveLength(3);
  });

  it("busca por restaurante, dueño o email, sin mayúsculas ni tildes", () => {
    expect(ids(filterSubscribers(all, { ...EMPTY_SUBSCRIBERS_FILTERS, q: "fogon" }))).toEqual([3]);
    expect(ids(filterSubscribers(all, { ...EMPTY_SUBSCRIBERS_FILTERS, q: "PEREZ" }))).toEqual([1]);
    expect(ids(filterSubscribers(all, { ...EMPTY_SUBSCRIBERS_FILTERS, q: "@cantina" }))).toEqual([2]);
    expect(ids(filterSubscribers(all, { ...EMPTY_SUBSCRIBERS_FILTERS, q: "   " }))).toEqual([1, 2, 3]);
  });

  it("filtra por estado del pago, por plan y por comprobante por revisar", () => {
    expect(ids(filterSubscribers(all, { ...EMPTY_SUBSCRIBERS_FILTERS, standing: "UNPAID" }))).toEqual([2]);
    expect(ids(filterSubscribers(all, { ...EMPTY_SUBSCRIBERS_FILTERS, plan: "BASIC" }))).toEqual([3]);
    expect(ids(filterSubscribers(all, { ...EMPTY_SUBSCRIBERS_FILTERS, pendingClaim: true }))).toEqual([2]);
  });

  it("finds the restaurants on the LIGHT plan and on the FREE plan, and the Free ones are not among the paid ones", () => {
    const light = makeSubscriber({ establishmentId: 4, establishmentName: "Café Light", planType: "LIGHT" });
    const free = makeSubscriber({ establishmentId: 5, establishmentName: "Café Free", planType: "FREE", source: "FREE_PLAN", coveredUntil: null });
    const rows = [...all, light, free];

    expect(ids(filterSubscribers(rows, { ...EMPTY_SUBSCRIBERS_FILTERS, plan: "LIGHT" }))).toEqual([4]);
    expect(ids(filterSubscribers(rows, { ...EMPTY_SUBSCRIBERS_FILTERS, plan: "FREE" }))).toEqual([5]);
    expect(ids(filterSubscribers(rows, { ...EMPTY_SUBSCRIBERS_FILTERS, standing: "FREE_PLAN" }))).toEqual([5]);
    expect(ids(filterSubscribers(rows, { ...EMPTY_SUBSCRIBERS_FILTERS, standing: "PAID" }))).toEqual([1, 4]);
  });

  it("los filtros se combinan con Y", () => {
    expect(ids(filterSubscribers(all, { q: "la", standing: "PAID", plan: "PRO", pendingClaim: false }))).toEqual([1]);
    expect(filterSubscribers(all, { q: "la", standing: "GRACE", plan: "", pendingClaim: false })).toEqual([]);
  });

  it("dice si hay algún filtro puesto", () => {
    expect(hasActiveSubscribersFilters(EMPTY_SUBSCRIBERS_FILTERS)).toBe(false);
    expect(hasActiveSubscribersFilters({ ...EMPTY_SUBSCRIBERS_FILTERS, q: "  " })).toBe(false);
    expect(hasActiveSubscribersFilters({ ...EMPTY_SUBSCRIBERS_FILTERS, pendingClaim: true })).toBe(true);
  });
});

describe("countByStanding", () => {
  it("cuenta cada restaurante en un solo lugar", () => {
    const rows = [
      makeSubscriber(),
      makeSubscriber(),
      makeSubscriber({ state: "GRACE" }),
      makeUnpaidSubscriber(),
      makeUnpaidSubscriber({ lockedReason: "CANCELLED" }),
      makeSubscriber({ state: "ENDING" }),
    ];

    const counts = countByStanding(rows);

    expect(counts).toMatchObject({ PAID: 2, GRACE: 1, UNPAID: 1, CANCELLED: 1, LEAVING: 1, BONIFIED: 0, FREE_PLAN: 0, NO_PLAN: 0, UNKNOWN: 0 });
    expect(Object.values(counts).reduce((sum, n) => sum + n, 0)).toBe(rows.length);
  });

  it("counts the restaurants on the Free plan apart: 'Al día' only counts the ones that pay", () => {
    const free = makeSubscriber({ planType: "FREE", source: "FREE_PLAN", coveredUntil: null });

    const counts = countByStanding([makeSubscriber(), free, free]);

    expect(counts).toMatchObject({ PAID: 1, FREE_PLAN: 2 });
  });

  it("el resumen ofrece todos los lugares menos «sin clasificar»", () => {
    expect(SUBSCRIBER_STANDINGS).toHaveLength(8);
    expect(SUBSCRIBER_STANDINGS).toContain("FREE_PLAN");
    expect(SUBSCRIBER_STANDINGS).not.toContain("UNKNOWN");
  });
});

describe("nextDateOf", () => {
  it("un pago por vencer es 'due' con la fecha del próximo pago", () => {
    expect(nextDateOf(makeSubscriber())).toEqual({ kind: "due", at: "2027-01-05T00:00:00.000Z" });
  });

  it("una baja programada muestra el día en que termina el plan", () => {
    const leaving = makeSubscriber({
      state: "ENDING",
      nextPaymentAt: null,
      coveredUntil: "2027-01-04T00:00:00.000Z",
      cancellation: { requestedAt: "2026-12-05T10:00:00.000Z", endsAt: "2027-01-04T00:00:00.000Z" },
    });

    expect(nextDateOf(leaving)).toEqual({ kind: "ends", at: "2027-01-04T00:00:00.000Z" });
  });

  it("un restaurante sin nada por pagar no tiene fecha", () => {
    expect(nextDateOf(makeUnpaidSubscriber())).toEqual({ kind: "none", at: null });
  });
});

describe("daysUntil y relativeDaysLabel", () => {
  it("cuenta días enteros hacia adelante y hacia atrás", () => {
    expect(daysUntil("2026-12-08T12:00:00.000Z", NOW)).toBe(3);
    expect(daysUntil("2026-12-03T12:00:00.000Z", NOW)).toBe(-2);
    expect(daysUntil("2026-12-05T18:00:00.000Z", NOW)).toBe(0);
  });

  it("sin fecha o con una fecha inválida no inventa un número", () => {
    expect(daysUntil(null, NOW)).toBeNull();
    expect(daysUntil("no es una fecha", NOW)).toBeNull();
  });

  it.each([
    [0, "hoy"],
    [1, "en 1 día"],
    [3, "en 3 días"],
    [-1, "hace 1 día"],
    [-2, "hace 2 días"],
  ])("%i días se dice «%s»", (days, text) => {
    expect(relativeDaysLabel(days)).toBe(text);
  });
});

describe("sortSubscribers", () => {
  it("a restaurant on the Free plan needs no action: it goes last, after the paid and the bonified ones", () => {
    const rows = [
      makeSubscriber({ establishmentId: 1, establishmentName: "Free", planType: "FREE", source: "FREE_PLAN", coveredUntil: null, nextPaymentAt: null }),
      makeSubscriber({ establishmentId: 2, establishmentName: "Paga" }),
      makeSubscriber({ establishmentId: 3, establishmentName: "Bonificado", state: "BONIFIED", nextPaymentAt: null }),
      makeUnpaidSubscriber({ establishmentId: 4, establishmentName: "Impago" }),
    ];

    expect(sortSubscribers(rows).map((row) => row.establishmentName)).toEqual(["Impago", "Paga", "Bonificado", "Free"]);
  });

  it("primero a quien OrderNow tiene que atender: bloqueados, vencidos, bajas, y al final los que están al día", () => {
    const rows = [
      makeSubscriber({ establishmentId: 1, establishmentName: "Paga" }),
      makeSubscriber({ establishmentId: 2, establishmentName: "Bonificado", state: "BONIFIED", nextPaymentAt: null }),
      makeSubscriber({ establishmentId: 3, establishmentName: "Se va", state: "ENDING" }),
      makeSubscriber({ establishmentId: 4, establishmentName: "Vencido", state: "GRACE" }),
      makeUnpaidSubscriber({ establishmentId: 5, establishmentName: "Impago" }),
      makeUnpaidSubscriber({ establishmentId: 6, establishmentName: "De baja", lockedReason: "CANCELLED" }),
    ];

    expect(sortSubscribers(rows).map((row) => row.establishmentName)).toEqual(["Impago", "Vencido", "Se va", "De baja", "Paga", "Bonificado"]);
  });

  it("dentro del mismo lugar, el pago que vence antes va primero y los que no tienen fecha al final", () => {
    const rows = [
      makeSubscriber({ establishmentId: 1, establishmentName: "C", nextPaymentAt: "2027-03-01T00:00:00.000Z" }),
      makeSubscriber({ establishmentId: 2, establishmentName: "B", nextPaymentAt: null }),
      makeSubscriber({ establishmentId: 3, establishmentName: "A", nextPaymentAt: "2027-01-01T00:00:00.000Z" }),
    ];

    expect(sortSubscribers(rows).map((row) => row.establishmentName)).toEqual(["A", "C", "B"]);
  });

  it("con todo igual desempata por nombre y no reordena la lista que recibe", () => {
    const rows = [makeUnpaidSubscriber({ establishmentId: 1, establishmentName: "Zeta" }), makeUnpaidSubscriber({ establishmentId: 2, establishmentName: "Álamo" })];
    const before = [...rows];

    expect(sortSubscribers(rows).map((row) => row.establishmentName)).toEqual(["Álamo", "Zeta"]);
    expect(rows).toEqual(before);
  });
});
