import { describe, expect, it } from "vitest";
import { codesListedBy, plansBelow, withoutCovered } from "@/modules/admin/utils/planChain";
import { makePlan } from "../../../helpers/plans";

const free = makePlan({ id: 1, planType: "FREE", displayName: "Gratis", pricingFeatures: ["QR", "KITCHEN"] });
const light = makePlan({ id: 2, planType: "LIGHT", displayName: "Light", pricingFeatures: ["OPTIONS"] });
const basic = makePlan({ id: 3, planType: "BASIC", displayName: "Basic", sellable: false, pricingFeatures: ["PAYMENTS"] });
const pro = makePlan({ id: 4, planType: "PRO", displayName: "Pro", pricingFeatures: ["TABLES"] });

describe("plansBelow", () => {
  it("lists the plans under one, from the lowest tier up, whatever order they come in", () => {
    expect(plansBelow([pro, light, free], "PRO").map((plan) => plan.planType)).toEqual(["FREE", "LIGHT"]);
  });

  it("puts BASIC under LIGHT: BASIC only has FREE below it, and LIGHT has both", () => {
    const manualBasic = makePlan({ id: 6, planType: "BASIC", displayName: "Basic", pricingFeatures: ["PROMOTIONS"] });

    expect(plansBelow([light, manualBasic, free], "BASIC").map((plan) => plan.planType)).toEqual(["FREE"]);
    expect(plansBelow([light, manualBasic, free], "LIGHT").map((plan) => plan.planType)).toEqual(["FREE", "BASIC"]);
    expect(plansBelow([light, manualBasic, free, pro], "PRO").map((plan) => plan.planType)).toEqual(["FREE", "BASIC", "LIGHT"]);
  });

  it("is empty for the first plan and for a type that is not one of the tiers", () => {
    expect(plansBelow([free, light], "FREE")).toEqual([]);
    expect(plansBelow([free, light], "MYSTERY")).toEqual([]);
    expect(plansBelow([free, light], "")).toEqual([]);
  });

  it("leaves out a plan the pricing page does not show: off, or no longer sold", () => {
    const off = makePlan({ id: 5, planType: "LIGHT", active: false });
    expect(plansBelow([free, off, basic, pro], "PRO").map((plan) => plan.planType)).toEqual(["FREE"]);
  });

  it("never counts the plan being edited as one of its own lower plans", () => {
    expect(plansBelow([free, light], "LIGHT", light.id).map((plan) => plan.planType)).toEqual(["FREE"]);
  });
});

describe("codesListedBy / withoutCovered", () => {
  it("joins what the plans list and takes it off a selection, keeping the order", () => {
    const covered = codesListedBy([free, light]);
    expect([...covered].sort()).toEqual(["KITCHEN", "OPTIONS", "QR"]);
    expect(withoutCovered(["TABLES", "QR", "SPLIT", "OPTIONS"], covered)).toEqual(["TABLES", "SPLIT"]);
  });

  it("reads a plan with no list as listing nothing", () => {
    expect(codesListedBy([{ ...free, pricingFeatures: undefined }]).size).toBe(0);
  });
});
