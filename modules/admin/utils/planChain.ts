import type { Plan } from "../types/plan";
import { PLAN_TYPES } from "../validations/planValidation";
import { sortPlans, tierIndex } from "./sortPlans";

/**
 * A plan only loads what it ADDS to the plan below ("Todo lo del plan anterior, más:"): the pricing page shows each plan
 * with everything the plans under it list plus its own lines. This keeps that chain in one place, the same one the web
 * builds from `GET /subscriptions/plans`.
 */

/**
 * The plans under one: the ones the pricing page shows below it (active and for sale, in tier order). The plan being edited
 * never counts as one of its own lower plans, and a type that is not one of the tiers has nothing below it.
 */
export function plansBelow(plans: readonly Plan[], planType: string, planId?: number): Plan[] {
  if (!(PLAN_TYPES as readonly string[]).includes(planType)) return [];
  const tier = tierIndex(planType);
  return sortPlans(plans.filter((plan) => plan.id !== planId && plan.active && plan.sellable !== false)).filter(
    (plan) => tierIndex(plan.planType) < tier
  );
}

/** The codes the plans below already list: the lines that plan inherits and does not load again. */
export function codesListedBy(plans: readonly Plan[]): Set<string> {
  return new Set(plans.flatMap((plan) => plan.pricingFeatures ?? []));
}

/** What a plan has to store: the ticked lines that the plans below do not already cover. */
export const withoutCovered = (selected: readonly string[], covered: ReadonlySet<string>): string[] =>
  selected.filter((code) => !covered.has(code));
