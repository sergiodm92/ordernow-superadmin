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
  standingOf,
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

    expect(counts).toMatchObject({ PAID: 2, GRACE: 1, UNPAID: 1, CANCELLED: 1, LEAVING: 1, BONIFIED: 0, NO_PLAN: 0, UNKNOWN: 0 });
    expect(Object.values(counts).reduce((sum, n) => sum + n, 0)).toBe(rows.length);
  });

  it("el resumen ofrece todos los lugares menos «sin clasificar»", () => {
    expect(SUBSCRIBER_STANDINGS).toHaveLength(7);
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
