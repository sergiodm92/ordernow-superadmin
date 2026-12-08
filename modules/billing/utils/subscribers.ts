import type { StatusPillTone } from "@/components/common/StatusPill";
import type { Subscriber } from "../types/billing";

/**
 * Where a restaurant stands as far as paying goes: the state the backend derives from the dates, told apart by WHY a
 * locked restaurant is locked (it did not pay, it cancelled, it never had a plan). FREE_PLAN is a restaurant that pays
 * nothing and is not locked: where the FREE plan is on, one that nothing covers sits on it (state ACTIVE, source
 * FREE_PLAN), and it is counted apart so "Al día" only counts restaurants that pay.
 */
export type SubscriberStanding = "PAID" | "GRACE" | "UNPAID" | "LEAVING" | "CANCELLED" | "BONIFIED" | "FREE_PLAN" | "NO_PLAN" | "UNKNOWN";

/** The order of the summary and of the filter: first who is paid, then who has to pay, then who left. */
export const SUBSCRIBER_STANDINGS: readonly SubscriberStanding[] = [
  "PAID",
  "GRACE",
  "UNPAID",
  "LEAVING",
  "CANCELLED",
  "BONIFIED",
  "FREE_PLAN",
  "NO_PLAN",
];

/** The order of the table: whoever needs OrderNow to act comes first. */
const URGENCY: readonly SubscriberStanding[] = ["UNPAID", "GRACE", "LEAVING", "CANCELLED", "NO_PLAN", "UNKNOWN", "PAID", "BONIFIED", "FREE_PLAN"];

export const standingOf = (subscriber: Pick<Subscriber, "state" | "lockedReason"> & Partial<Pick<Subscriber, "source">>): SubscriberStanding => {
  switch (subscriber.state) {
    case "ACTIVE":
      return subscriber.source === "FREE_PLAN" ? "FREE_PLAN" : "PAID";
    case "GRACE":
      return "GRACE";
    case "ENDING":
      return "LEAVING";
    case "BONIFIED":
      return "BONIFIED";
    case "LOCKED":
      if (subscriber.lockedReason === "CANCELLED") return "CANCELLED";
      return subscriber.lockedReason === "UNPAID" ? "UNPAID" : "NO_PLAN";
    default:
      // A state this panel does not know yet: never told "al día" by guess
      return "UNKNOWN";
  }
};

const STANDING_LABELS: Record<SubscriberStanding, string> = {
  PAID: "Al día",
  GRACE: "Pago vencido",
  UNPAID: "Bloqueado por falta de pago",
  LEAVING: "Baja programada",
  CANCELLED: "Dado de baja",
  BONIFIED: "Bonificado",
  FREE_PLAN: "Plan Free",
  NO_PLAN: "Sin plan",
  UNKNOWN: "Sin clasificar",
};

const STANDING_TONES: Record<SubscriberStanding, StatusPillTone> = {
  PAID: "success",
  GRACE: "warning",
  UNPAID: "danger",
  LEAVING: "warning",
  CANCELLED: "neutral",
  BONIFIED: "info",
  FREE_PLAN: "neutral",
  NO_PLAN: "neutral",
  UNKNOWN: "neutral",
};

const STANDING_HELP: Record<SubscriberStanding, string> = {
  PAID: "Tiene un plan pago en vigencia: su período está corriendo.",
  GRACE: "Su período venció y se le toleran unos días para registrar el pago. Si no se registra, el restaurante se bloquea.",
  UNPAID: "Tuvo un plan, se terminó y su gracia también: está bloqueado hasta que se registre un pago, se le dé un período gratis o se confirme su comprobante.",
  LEAVING: "Pidió la baja: sigue con su plan hasta la fecha de fin y después se bloquea, salvo que vuelva a suscribirse.",
  CANCELLED: "Pidió la baja y esa baja ya terminó: está bloqueado y no hay nada pago después.",
  BONIFIED: "Tiene un período gratis otorgado por OrderNow.",
  FREE_PLAN: "Nada lo cubre (ni suscripción, ni pago, ni bonificación) y el servidor tiene activado el plan Free: no paga nada, pero tampoco está bloqueado.",
  NO_PLAN: "Nunca tuvo un plan: nada lo cubrió, así que está bloqueado.",
  UNKNOWN: "El backend informó un estado que este panel todavía no conoce.",
};

export const standingLabel = (standing: SubscriberStanding): string => STANDING_LABELS[standing];
export const standingTone = (standing: SubscriberStanding): StatusPillTone => STANDING_TONES[standing];
export const standingHelp = (standing: SubscriberStanding): string => STANDING_HELP[standing];

// ---- Filters ----

export interface SubscribersFilters {
  /** Free text: restaurant, owner or e-mail. */
  q: string;
  standing: "" | SubscriberStanding;
  /** A plan type; "" is any. */
  plan: string;
  /** Only the restaurants whose owner sent a receipt that OrderNow has not looked at. */
  pendingClaim: boolean;
}

export const EMPTY_SUBSCRIBERS_FILTERS: SubscribersFilters = { q: "", standing: "", plan: "", pendingClaim: false };

export const hasActiveSubscribersFilters = (filters: SubscribersFilters): boolean =>
  filters.q.trim() !== "" || filters.standing !== "" || filters.plan !== "" || filters.pendingClaim;

/** Lower case and without accents: "pérez" finds "Perez" and the other way round. */
const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const matchesText = (subscriber: Subscriber, query: string): boolean => {
  const needle = fold(query.trim());
  if (needle === "") return true;
  return [subscriber.establishmentName, subscriber.ownerName, subscriber.ownerEmail].some((field) => fold(field).includes(needle));
};

/** The rows that pass every filter (they combine with AND). */
export const filterSubscribers = (subscribers: readonly Subscriber[], filters: SubscribersFilters): Subscriber[] =>
  subscribers.filter(
    (subscriber) =>
      matchesText(subscriber, filters.q) &&
      (filters.standing === "" || standingOf(subscriber) === filters.standing) &&
      (filters.plan === "" || subscriber.planType === filters.plan) &&
      (!filters.pendingClaim || subscriber.pendingClaim)
  );

/** How many restaurants stand in each place. Everything is counted: the filters do not change what the summary says. */
export const countByStanding = (subscribers: readonly Subscriber[]): Record<SubscriberStanding, number> => {
  const counts: Record<SubscriberStanding, number> = {
    PAID: 0,
    GRACE: 0,
    UNPAID: 0,
    LEAVING: 0,
    CANCELLED: 0,
    BONIFIED: 0,
    FREE_PLAN: 0,
    NO_PLAN: 0,
    UNKNOWN: 0,
  };
  for (const subscriber of subscribers) counts[standingOf(subscriber)] += 1;
  return counts;
};

// ---- The date the row points at ----

/** What the "Próximo pago" cell says: a payment due, the day a cancellation ends the plan, or nothing. */
export interface NextDate {
  kind: "due" | "ends" | "none";
  at: string | null;
}

export const nextDateOf = (subscriber: Pick<Subscriber, "state" | "nextPaymentAt" | "cancellation" | "coveredUntil">): NextDate => {
  if (subscriber.state === "ENDING") {
    const at = subscriber.cancellation?.endsAt ?? subscriber.coveredUntil;
    return at ? { kind: "ends", at } : { kind: "none", at: null };
  }
  return subscriber.nextPaymentAt ? { kind: "due", at: subscriber.nextPaymentAt } : { kind: "none", at: null };
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from `now` to `iso` (negative when it is in the past), or null without a valid date. */
export const daysUntil = (iso: string | null | undefined, now: Date): number | null => {
  if (!iso) return null;
  const value = new Date(iso).getTime();
  return Number.isNaN(value) ? null : Math.trunc((value - now.getTime()) / DAY_MS);
};

/** "hoy", "en 3 días", "hace 2 días": how far the date is, for the line under it. */
export const relativeDaysLabel = (days: number): string => {
  if (days === 0) return "hoy";
  const abs = Math.abs(days);
  const unit = abs === 1 ? "día" : "días";
  return days > 0 ? `en ${abs} ${unit}` : `hace ${abs} ${unit}`;
};

// ---- Order ----

const time = (iso: string | null | undefined): number => {
  if (!iso) return Number.POSITIVE_INFINITY;
  const value = new Date(iso).getTime();
  return Number.isNaN(value) ? Number.POSITIVE_INFINITY : value;
};

/**
 * Whoever needs OrderNow to act first (blocked, late, leaving), then the soonest date a payment is due, then the name.
 * A copy: the list it receives is never reordered.
 */
export const sortSubscribers = (subscribers: readonly Subscriber[]): Subscriber[] =>
  [...subscribers].sort(
    (a, b) =>
      URGENCY.indexOf(standingOf(a)) - URGENCY.indexOf(standingOf(b)) ||
      // Infinity - Infinity is NaN: compare, do not subtract
      Math.sign(time(nextDateOf(a).at) - time(nextDateOf(b).at)) ||
      a.establishmentName.localeCompare(b.establishmentName, "es")
  );
