import { describe, expect, it } from "vitest";
import {
  BILLABLE_PLAN_TYPES,
  claimRequestLabel,
  entitlementSourceLabel,
  entitlementStateHelp,
  planTypeLabel,
  requestedMonthsLabel,
} from "@/modules/billing/utils/billingLabels";

describe("BILLABLE_PLAN_TYPES", () => {
  it("lists the paid plans lowest tier first, BASIC below LIGHT and FREE left out", () => {
    expect([...BILLABLE_PLAN_TYPES]).toEqual(["BASIC", "LIGHT", "PRO", "ENTERPRISE"]);
  });
});

describe("planTypeLabel", () => {
  it("names every plan type, FREE and LIGHT included", () => {
    expect(["FREE", "BASIC", "LIGHT", "PRO", "ENTERPRISE"].map(planTypeLabel)).toEqual(["Free", "Basic", "Light", "Pro", "Enterprise"]);
  });
});

describe("entitlementSourceLabel", () => {
  it("words every source the backend sends, FREE_PLAN included, without showing the raw enum", () => {
    expect(entitlementSourceLabel("FREE_PLAN")).toBe("Plan Free (sin suscripción, pago ni bonificación)");
    expect(entitlementSourceLabel("MANUAL_PAYMENT")).toBe("Pago registrado a mano");
    expect(entitlementSourceLabel("GRANT")).toBe("Bonificación de meses gratis");
    expect(entitlementSourceLabel("SUBSCRIPTION")).toMatch(/^Suscripción del dueño/);
  });

  it("falls back to the value itself for a source this panel does not know yet", () => {
    expect(entitlementSourceLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW");
  });
});

describe("entitlementStateHelp", () => {
  it("says an ACTIVE restaurant can be on the FREE plan where that plan is on", () => {
    expect(entitlementStateHelp("ACTIVE")).toMatch(/plan Free/);
  });
});

describe("requestedMonthsLabel", () => {
  it("writes 1 month in the singular and the rest in the plural", () => {
    expect(requestedMonthsLabel(1)).toBe("1 mes");
    expect(requestedMonthsLabel(12)).toBe("12 meses");
  });
});

describe("claimRequestLabel", () => {
  it("joins the plan and the months the restaurant asked for", () => {
    expect(claimRequestLabel({ requestedPlanType: "LIGHT", requestedMonths: 12 })).toBe("Light · 12 meses");
    expect(claimRequestLabel({ requestedPlanType: "PRO", requestedMonths: 1 })).toBe("Pro · 1 mes");
  });

  it("is null when the receipt was sent without saying (old claims)", () => {
    expect(claimRequestLabel({ requestedPlanType: null, requestedMonths: null })).toBeNull();
  });

  it("never prints a half-empty request", () => {
    expect(claimRequestLabel({ requestedPlanType: "BASIC", requestedMonths: null })).toBe("Basic");
    expect(claimRequestLabel({ requestedPlanType: null, requestedMonths: 12 })).toBe("12 meses");
  });
});
