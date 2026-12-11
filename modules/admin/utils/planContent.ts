import type { Schemas } from "@/types/api";

/** Cómo acompaña OrderNow la puesta en marcha de un restaurante en un plan con soporte. */
export type SupportOnboarding = Schemas["SupportOnboarding"];

/** Los niveles de soporte, del que menos acompaña al que más. */
const SUPPORT_LABELS: Record<SupportOnboarding, string> = {
  GUIDE: "Guía paso a paso",
  SESSION: "Sesión para cargar la carta",
  SESSION_FOLLOW_UP: "Sesión y seguimiento",
};

export const SUPPORT_LEVELS = Object.keys(SUPPORT_LABELS) as [SupportOnboarding, ...SupportOnboarding[]];

/**
 * El select de soporte necesita un valor de texto para "sin soporte" (el backend lo guarda como null; un
 * `<SelectItem>` no puede tener valor vacío).
 */
export const NO_SUPPORT = "NONE";
export type SupportChoice = SupportOnboarding | typeof NO_SUPPORT;

export const NO_SUPPORT_LABEL = "Sin soporte";

/** Los valores del select, "Sin soporte" primero. */
export const SUPPORT_CHOICE_VALUES: [SupportChoice, ...SupportChoice[]] = [NO_SUPPORT, ...SUPPORT_LEVELS];

/** Las opciones del select, con su rótulo. */
export const SUPPORT_CHOICES: readonly { value: SupportChoice; label: string }[] = SUPPORT_CHOICE_VALUES.map((value) => ({
  value,
  label: value === NO_SUPPORT ? NO_SUPPORT_LABEL : SUPPORT_LABELS[value],
}));

/** El soporte de un plan como valor del select: sin soporte (null) o sin dato es "Sin soporte". */
export const toSupportChoice = (support: SupportOnboarding | null | undefined): SupportChoice => support ?? NO_SUPPORT;

/** Lo que se manda al backend: "Sin soporte" es null. */
export const fromSupportChoice = (choice: SupportChoice): SupportOnboarding | null =>
  choice === NO_SUPPORT ? null : choice;

/** El rótulo del soporte de un plan, para la tabla y el detalle. */
export const supportLabel = (support: SupportOnboarding | null | undefined): string =>
  support ? SUPPORT_LABELS[support] : NO_SUPPORT_LABEL;
