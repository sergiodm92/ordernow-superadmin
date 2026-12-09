import { describe, expect, it } from "vitest";
import {
  isAssignedPlanInForce,
  isAssignedPlanLapsed,
  providerLabel,
  statusLabel,
} from "@/modules/admin/utils/subscriptionLabels";
import { daysFromNow } from "../../../helpers/subscriptions";

const NOW = new Date("2026-12-09T12:00:00.000Z");
const IN_FORCE = "2026-12-20T12:00:00.000Z";
const LAPSED = "2026-12-01T12:00:00.000Z";

describe("isAssignedPlanInForce: el fin lo dice el backend, la UI solo lo compara con el reloj", () => {
  it("está vigente mientras assignedPlanCoveredUntil es posterior a ahora (un plan ACTIVE con su gracia, o un CANCELED hasta fin de mes)", () => {
    expect(isAssignedPlanInForce({ assignedPlanCoveredUntil: IN_FORCE }, NOW)).toBe(true);
    // The exact instant is already "after which it entitles nothing"
    expect(isAssignedPlanInForce({ assignedPlanCoveredUntil: NOW.toISOString() }, NOW)).toBe(false);
    expect(isAssignedPlanInForce({ assignedPlanCoveredUntil: new Date(NOW.getTime() + 1).toISOString() }, NOW)).toBe(true);
  });

  it("un plan vencido (la fecha ya pasó) no está vigente aunque la suscripción siga diciendo ACTIVE", () => {
    expect(isAssignedPlanInForce({ assignedPlanCoveredUntil: LAPSED }, NOW)).toBe(false);
  });

  it("sin fecha no está vigente: null (FREE, un proveedor, otro estado) o un backend que no manda el campo", () => {
    expect(isAssignedPlanInForce({ assignedPlanCoveredUntil: null }, NOW)).toBe(false);
    expect(isAssignedPlanInForce({}, NOW)).toBe(false);
    expect(isAssignedPlanInForce({ assignedPlanCoveredUntil: "" }, NOW)).toBe(false);
    expect(isAssignedPlanInForce(undefined, NOW)).toBe(false);
    expect(isAssignedPlanInForce(null, NOW)).toBe(false);
  });

  it("una fecha que no es una fecha no cuenta como vigente", () => {
    expect(isAssignedPlanInForce({ assignedPlanCoveredUntil: "pronto" }, NOW)).toBe(false);
  });

  it("usa el reloj real cuando no se le da uno", () => {
    expect(isAssignedPlanInForce({ assignedPlanCoveredUntil: daysFromNow(3) })).toBe(true);
    expect(isAssignedPlanInForce({ assignedPlanCoveredUntil: daysFromNow(-3) })).toBe(false);
  });
});

describe("isAssignedPlanLapsed", () => {
  it("es true solo cuando hay una fecha y ya no está por delante", () => {
    expect(isAssignedPlanLapsed({ assignedPlanCoveredUntil: LAPSED }, NOW)).toBe(true);
    expect(isAssignedPlanLapsed({ assignedPlanCoveredUntil: NOW.toISOString() }, NOW)).toBe(true);
    expect(isAssignedPlanLapsed({ assignedPlanCoveredUntil: IN_FORCE }, NOW)).toBe(false);
  });

  it("es false sin fecha (nada que haya vencido): FREE, un proveedor, un backend sin el campo o una fecha inválida", () => {
    expect(isAssignedPlanLapsed({ assignedPlanCoveredUntil: null }, NOW)).toBe(false);
    expect(isAssignedPlanLapsed({}, NOW)).toBe(false);
    expect(isAssignedPlanLapsed(undefined, NOW)).toBe(false);
    expect(isAssignedPlanLapsed({ assignedPlanCoveredUntil: "pronto" }, NOW)).toBe(false);
    expect(isAssignedPlanLapsed({ assignedPlanCoveredUntil: daysFromNow(-3) })).toBe(true);
  });
});

describe("etiquetas", () => {
  it("traduce los estados y proveedores que conoce", () => {
    expect(statusLabel("PAST_DUE")).toBe("Pago vencido");
    expect(providerLabel("MERCADO_PAGO")).toBe("Mercado Pago");
  });

  it("muestra tal cual un valor que no conoce, en vez de romper", () => {
    expect(statusLabel("PAUSED")).toBe("PAUSED");
    expect(providerLabel("PAYPAL")).toBe("PAYPAL");
  });
});
