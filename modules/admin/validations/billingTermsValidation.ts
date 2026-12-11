import * as z from "zod";
import type { BillingTerms, UpdateBillingTermsPayload } from "../types/platformSettings";
import { DISCOUNTED_TERM_MONTHS, MAX_TERM_DISCOUNT_PERCENT, termDiscountOf } from "../utils/billingTerms";

export const TERM_DISCOUNT_MESSAGES = {
  required: `Ingresá un porcentaje de 0 a ${MAX_TERM_DISCOUNT_PERCENT} (0 = sin descuento).`,
  format: "El descuento debe ser un número entero, sin decimales ni símbolos (ej. 10).",
  max: `El descuento no puede superar el ${MAX_TERM_DISCOUNT_PERCENT} %.`,
} as const;

const DIGITS_ONLY = /^\d+$/;

/** Lo que se escribió en un campo de descuento, como número. Lo que no es un entero de 0 a 90 devuelve NaN. */
export function parseTermDiscountInput(text: string): number {
  const trimmed = text.trim();
  if (!DIGITS_ONLY.test(trimmed)) return Number.NaN;
  const percent = Number(trimmed);
  return percent > MAX_TERM_DISCOUNT_PERCENT ? Number.NaN : percent;
}

/** Mensaje de error de un descuento escrito, o undefined si es válido. */
export function getTermDiscountError(text: string): string | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return TERM_DISCOUNT_MESSAGES.required;
  if (!DIGITS_ONLY.test(trimmed)) return TERM_DISCOUNT_MESSAGES.format;
  if (Number(trimmed) > MAX_TERM_DISCOUNT_PERCENT) return TERM_DISCOUNT_MESSAGES.max;
  return undefined;
}

const discountSchema = z
  .string({ required_error: TERM_DISCOUNT_MESSAGES.required, invalid_type_error: TERM_DISCOUNT_MESSAGES.required })
  .superRefine((text, ctx) => {
    const message = getTermDiscountError(text);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  });

export const billingTermsSchema = z.object({
  discount3: discountSchema,
  discount6: discountSchema,
  discount12: discountSchema,
});

export type BillingTermsFormValues = z.infer<typeof billingTermsSchema>;

/** El campo del formulario de cada período. */
export const TERM_FIELDS = {
  3: "discount3",
  6: "discount6",
  12: "discount12",
} as const satisfies Record<(typeof DISCOUNTED_TERM_MONTHS)[number], keyof BillingTermsFormValues>;

/** Valores iniciales: el descuento que guardó el backend en cada período (0 si no lo trae). */
export function getBillingTermsDefaults(terms?: BillingTerms): BillingTermsFormValues {
  return {
    discount3: String(termDiscountOf(terms?.terms, 3)),
    discount6: String(termDiscountOf(terms?.terms, 6)),
    discount12: String(termDiscountOf(terms?.terms, 12)),
  };
}

/** Cuerpo de PUT /platform-settings/billing-terms: los tres períodos con descuento. El mensual no lleva. */
export function buildBillingTermsPayload(values: BillingTermsFormValues): UpdateBillingTermsPayload {
  return {
    terms: DISCOUNTED_TERM_MONTHS.map((months) => ({
      months,
      discountPercent: parseTermDiscountInput(values[TERM_FIELDS[months]]),
    })),
  };
}
