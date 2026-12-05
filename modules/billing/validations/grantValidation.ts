import type { BillablePlanType, CreateGrantsBody, SubscriptionGrantType } from "../types/billing";
import { addMonths, endOfDayExclusive, parseDateInput, startOfDayInstant } from "../utils/billingDates";

export const GRANT_REASON_MAX_LENGTH = 255;
export const MAX_GRANT_ESTABLISHMENTS = 50;
export const MIN_GRANT_MONTHS = 1;
export const MAX_GRANT_MONTHS = 36;
export const MIN_GRANT_PERCENT = 1;
export const MAX_GRANT_PERCENT = 99;

export type GrantEndMode = "months" | "date";

export interface CreateGrantForm {
  establishmentIds: number[];
  type: SubscriptionGrantType;
  /** Only for FREE_PERIOD. */
  planType: BillablePlanType | "";
  /** Only for PERCENT_DISCOUNT. */
  percent: string;
  /** "YYYY-MM-DD"; "" = now. */
  startsAt: string;
  endMode: GrantEndMode;
  months: string;
  /** "YYYY-MM-DD", the last day the grant applies. */
  endsAt: string;
  reason: string;
}

export type CreateGrantErrors = Partial<Record<keyof CreateGrantForm, string>>;

const whole = (text: string): number => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);

/** The instant the grant starts: the day typed (today is now), or now when none is. */
const startInstant = (form: CreateGrantForm, now: Date): Date | null => {
  if (form.startsAt.trim() === "") return now;
  const day = parseDateInput(form.startsAt);
  return day ? startOfDayInstant(day, now) : null;
};

/** What is wrong with the form, field by field. An empty object means it can be sent. */
export const validateCreateGrant = (form: CreateGrantForm, now: Date = new Date()): CreateGrantErrors => {
  const errors: CreateGrantErrors = {};

  if (form.establishmentIds.length === 0) errors.establishmentIds = "Elige al menos un restaurante.";
  else if (form.establishmentIds.length > MAX_GRANT_ESTABLISHMENTS) {
    errors.establishmentIds = `Se puede bonificar hasta ${MAX_GRANT_ESTABLISHMENTS} restaurantes a la vez.`;
  }

  if (form.type === "FREE_PERIOD") {
    if (!form.planType) errors.planType = "Elige el plan que se regala.";
  } else {
    const percent = whole(form.percent);
    if (form.percent.trim() === "") errors.percent = "Escribe el porcentaje de descuento.";
    else if (!Number.isInteger(percent) || percent < MIN_GRANT_PERCENT || percent > MAX_GRANT_PERCENT) {
      errors.percent = `El descuento es un número entero de ${MIN_GRANT_PERCENT} a ${MAX_GRANT_PERCENT}. Para el 100 % usa «Meses gratis».`;
    }
  }

  const start = startInstant(form, now);
  if (start === null) errors.startsAt = "El inicio no es una fecha válida.";

  if (form.endMode === "months") {
    const months = whole(form.months);
    if (!Number.isInteger(months) || months < MIN_GRANT_MONTHS || months > MAX_GRANT_MONTHS) {
      errors.months = `La duración es un número entero de meses, de ${MIN_GRANT_MONTHS} a ${MAX_GRANT_MONTHS}.`;
    } else if (start && addMonths(start, months).getTime() <= now.getTime()) {
      // A start in the past is accepted only while the grant still runs: the backend answers 400 (in English) to one that is over already.
      errors.startsAt = "Con ese inicio y esa duración la bonificación ya habría terminado. Elige un inicio más reciente o más meses.";
    }
  } else {
    const endDay = parseDateInput(form.endsAt);
    if (!endDay) errors.endsAt = "Elige el último día de la bonificación.";
    else {
      const end = endOfDayExclusive(endDay);
      if (end.getTime() <= now.getTime()) errors.endsAt = "La bonificación tiene que terminar en el futuro.";
      else if (start && end.getTime() <= start.getTime()) errors.endsAt = "La bonificación tiene que terminar después de empezar.";
    }
  }

  const reason = form.reason.trim();
  if (!reason) errors.reason = "El motivo es obligatorio.";
  else if (reason.length > GRANT_REASON_MAX_LENGTH) errors.reason = `El motivo admite hasta ${GRANT_REASON_MAX_LENGTH} caracteres.`;

  return errors;
};

/**
 * The body of POST /subscriptions/admin/grants. A FREE_PERIOD carries `planType` and never `percent`, a
 * PERCENT_DISCOUNT the opposite, and exactly one of `months` and `endsAt` goes: the backend answers 400 to
 * anything else. Call it with a form that validated.
 */
export const toCreateGrantsBody = (form: CreateGrantForm, now: Date = new Date()): CreateGrantsBody => {
  const body: CreateGrantsBody = {
    establishmentIds: [...form.establishmentIds],
    type: form.type,
    reason: form.reason.trim(),
  };

  if (form.type === "FREE_PERIOD") body.planType = form.planType as BillablePlanType;
  else body.percent = whole(form.percent);

  if (form.startsAt.trim() !== "") {
    const start = startInstant(form, now);
    if (start) body.startsAt = start.toISOString();
  }

  if (form.endMode === "months") body.months = whole(form.months);
  else body.endsAt = endOfDayExclusive(parseDateInput(form.endsAt) as Date).toISOString();

  return body;
};

/** The reason a restaurant reads when its receipt is rejected: up to 500 characters (a void or a revocation takes 255). */
export const CLAIM_REJECT_REASON_MAX_LENGTH = 500;

/**
 * A reason for a void, a revocation or a rejection: required, trimmed, 1 to `maxLength` characters (255 by default).
 * Undefined when it is fine.
 */
export const validateReason = (reason: string, maxLength: number = GRANT_REASON_MAX_LENGTH): string | undefined => {
  const text = reason.trim();
  if (!text) return "El motivo es obligatorio.";
  if (text.length > maxLength) return `El motivo admite hasta ${maxLength} caracteres.`;
  return undefined;
};
