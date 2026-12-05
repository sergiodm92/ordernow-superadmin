import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAYMENT_CLAIMS_FILTERS,
  hasActivePaymentClaimsFilters,
  paymentClaimsPath,
  toPaymentClaimsQuery,
  EMPTY_GRANTS_FILTERS,
  EMPTY_PAYMENTS_FILTERS,
  hasActiveGrantsFilters,
  hasActivePaymentsFilters,
  isDateRangeInverted,
  toGrantsQuery,
  toPaymentsQuery,
} from "@/modules/billing/utils/billingFilters";

describe("toPaymentsQuery", () => {
  it("sin filtros manda solo la página (0-based) y el tamaño", () => {
    expect(toPaymentsQuery(EMPTY_PAYMENTS_FILTERS, 0, 20)).toEqual({ page: 0, size: 20 });
  });

  it("cada filtro con valor pasa con el nombre que espera el backend; los vacíos no viajan", () => {
    const query = toPaymentsQuery(
      { ...EMPTY_PAYMENTS_FILTERS, establishmentId: 12, ownerId: "owner-uuid", source: "MANUAL", status: "VOIDED", method: "CASH" },
      3,
      20
    );

    expect(query).toEqual({ page: 3, size: 20, establishmentId: 12, ownerId: "owner-uuid", source: "MANUAL", status: "VOIDED", method: "CASH" });
  });

  it("'desde' es el comienzo de ese día y 'hasta' INCLUYE ese día: va el comienzo del siguiente (el backend excluye `to`)", () => {
    const query = toPaymentsQuery({ ...EMPTY_PAYMENTS_FILTERS, from: "2026-12-01", to: "2026-12-31" }, 0, 20);

    expect(query.from).toBe(new Date(2026, 11, 1).toISOString());
    expect(query.to).toBe(new Date(2027, 0, 1).toISOString());
  });

  it("una fecha que no es un día real no viaja", () => {
    const query = toPaymentsQuery({ ...EMPTY_PAYMENTS_FILTERS, from: "2026-02-30", to: "nope" }, 0, 20);

    expect(query).not.toHaveProperty("from");
    expect(query).not.toHaveProperty("to");
  });

  it("el restaurante 0 no existe, pero null es 'todos': solo null se omite", () => {
    expect(toPaymentsQuery({ ...EMPTY_PAYMENTS_FILTERS, establishmentId: null }, 0, 20)).not.toHaveProperty("establishmentId");
  });
});

describe("toGrantsQuery", () => {
  it("pasa restaurante, dueño, tipo y estado cuando están, y la página 0-based", () => {
    expect(toGrantsQuery(EMPTY_GRANTS_FILTERS, 0, 20)).toEqual({ page: 0, size: 20 });
    expect(toGrantsQuery({ establishmentId: 7, ownerId: "o", type: "PERCENT_DISCOUNT", state: "SCHEDULED" }, 2, 20)).toEqual({
      page: 2,
      size: 20,
      establishmentId: 7,
      ownerId: "o",
      type: "PERCENT_DISCOUNT",
      state: "SCHEDULED",
    });
  });
});

describe("filtros activos y rango invertido", () => {
  it("detecta si algún filtro tiene valor", () => {
    expect(hasActivePaymentsFilters(EMPTY_PAYMENTS_FILTERS)).toBe(false);
    expect(hasActivePaymentsFilters({ ...EMPTY_PAYMENTS_FILTERS, from: "2026-12-01" })).toBe(true);
    expect(hasActiveGrantsFilters(EMPTY_GRANTS_FILTERS)).toBe(false);
    expect(hasActiveGrantsFilters({ ...EMPTY_GRANTS_FILTERS, state: "ACTIVE" })).toBe(true);
  });

  it("'hasta' anterior a 'desde' es un rango invertido; el mismo día no, y con uno solo no hay rango", () => {
    expect(isDateRangeInverted("2026-12-10", "2026-12-01")).toBe(true);
    expect(isDateRangeInverted("2026-12-10", "2026-12-10")).toBe(false);
    expect(isDateRangeInverted("2026-12-10", "")).toBe(false);
    expect(isDateRangeInverted("", "2026-12-01")).toBe(false);
  });
});

describe("filtros de comprobantes", () => {
  it("por defecto es la cola PENDING de todos los restaurantes, que no cuenta como filtrada", () => {
    expect(DEFAULT_PAYMENT_CLAIMS_FILTERS).toEqual({ status: "PENDING", establishmentId: null });
    expect(hasActivePaymentClaimsFilters(DEFAULT_PAYMENT_CLAIMS_FILTERS)).toBe(false);
    expect(hasActivePaymentClaimsFilters({ status: "ALL", establishmentId: null })).toBe(true);
    expect(hasActivePaymentClaimsFilters({ status: "PENDING", establishmentId: 12 })).toBe(true);
  });

  it("la consulta lleva siempre el estado (también ALL) y el restaurante solo si hay uno", () => {
    expect(toPaymentClaimsQuery({ status: "ALL", establishmentId: null }, 2, 20)).toEqual({ page: 2, size: 20, status: "ALL" });
    expect(toPaymentClaimsQuery({ status: "PENDING", establishmentId: 12 }, 0, 20)).toEqual({ page: 0, size: 20, status: "PENDING", establishmentId: 12 });
  });

  it("el enlace a la bandeja de un restaurante usa ?restaurante=", () => {
    expect(paymentClaimsPath(12)).toBe("/dashboard/payment-claims?restaurante=12");
    expect(paymentClaimsPath()).toBe("/dashboard/payment-claims");
    expect(paymentClaimsPath(null)).toBe("/dashboard/payment-claims");
  });
});
