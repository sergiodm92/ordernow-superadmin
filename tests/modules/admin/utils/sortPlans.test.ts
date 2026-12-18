import { describe, expect, it } from "vitest";
import { sortPlans } from "@/modules/admin/utils/sortPlans";
import { makePlan } from "../../../helpers/plans";

const types = (plans: { planType: string }[]) => plans.map((plan) => plan.planType);

describe("sortPlans", () => {
  it("ordena por nivel: FREE, BASIC, LIGHT, PRO, ENTERPRISE", () => {
    const sorted = sortPlans([
      makePlan({ id: 4, planType: "ENTERPRISE" }),
      makePlan({ id: 2, planType: "BASIC" }),
      makePlan({ id: 3, planType: "PRO" }),
      makePlan({ id: 1, planType: "FREE" }),
      makePlan({ id: 5, planType: "LIGHT" }),
    ]);

    expect(types(sorted)).toEqual(["FREE", "BASIC", "LIGHT", "PRO", "ENTERPRISE"]);
  });

  it("BASIC goes below LIGHT whatever their ids are (BASIC, the plan that only loads orders by hand, is the lowest paid tier)", () => {
    const sorted = sortPlans([
      makePlan({ id: 2, planType: "LIGHT" }),
      makePlan({ id: 9, planType: "BASIC" }),
      makePlan({ id: 1, planType: "FREE" }),
    ]);

    expect(types(sorted)).toEqual(["FREE", "BASIC", "LIGHT"]);
  });

  it("BASIC va entre FREE y LIGHT, venga como venga del backend", () => {
    const sorted = sortPlans([
      makePlan({ id: 9, planType: "LIGHT" }),
      makePlan({ id: 5, planType: "BASIC" }),
      makePlan({ id: 1, planType: "FREE" }),
    ]);

    expect(types(sorted)).toEqual(["FREE", "BASIC", "LIGHT"]);
  });

  it("no depende del id: un plan recreado (id más alto) sigue en su lugar", () => {
    const sorted = sortPlans([
      makePlan({ id: 1, planType: "FREE" }),
      makePlan({ id: 9, planType: "BASIC" }),
      makePlan({ id: 3, planType: "PRO" }),
    ]);

    expect(types(sorted)).toEqual(["FREE", "BASIC", "PRO"]);
  });

  it("con el mismo tipo, por id", () => {
    const sorted = sortPlans([
      makePlan({ id: 8, planType: "PRO" }),
      makePlan({ id: 5, planType: "PRO" }),
    ]);

    expect(sorted.map((plan) => plan.id)).toEqual([5, 8]);
  });

  it("un tipo que no se conoce va al final, entre sí por id", () => {
    const sorted = sortPlans([
      makePlan({ id: 7, planType: "LEGACY" }),
      makePlan({ id: 6, planType: "OTHER" }),
      makePlan({ id: 1, planType: "FREE" }),
    ]);

    expect(sorted.map((plan) => plan.id)).toEqual([1, 6, 7]);
  });

  it("no modifica la lista que recibe", () => {
    const plans = [makePlan({ id: 2, planType: "PRO" }), makePlan({ id: 1, planType: "FREE" })];

    sortPlans(plans);

    expect(plans.map((plan) => plan.id)).toEqual([2, 1]);
  });

  it("una lista vacía queda vacía", () => {
    expect(sortPlans([])).toEqual([]);
  });
});
