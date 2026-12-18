import * as z from "zod";
import type { CreatePlanDto, Plan, UpdatePlanPayload } from "../types/plan";
import { formatArsPrice, formatUsdPrice } from "../utils/formatPrice";
import {
  PLAN_MODULES,
  isMissingOrdersModule,
  normalizePlanModules,
  toCanonicalPlanModules,
} from "../utils/planModules";
import { NO_SUPPORT, SUPPORT_CHOICE_VALUES, fromSupportChoice, toSupportChoice } from "../utils/planContent";
import { keepCatalogCodes } from "../utils/pricingFeatures";

/**
 * Every plan type the backend knows, lowest tier first (BASIC, the plan that only loads orders by hand, sits below LIGHT):
 * it is also the order of the plans list (see `sortPlans`) and the chain of "everything in the plan below" (see `plansBelow`).
 */
export const PLAN_TYPES = ["FREE", "BASIC", "LIGHT", "PRO", "ENTERPRISE"] as const;

/** La columna `description` del backend guarda 255 caracteres: con más, el guardado falla con 409. */
export const PLAN_DESCRIPTION_MAX_LENGTH = 255;

/** El DTO del backend limita el nombre a 100 caracteres. */
export const PLAN_DISPLAY_NAME_MAX_LENGTH = 100;

/**
 * Lo más que acepta el backend como precio en pesos (pesos enteros): es lo que entra en la columna
 * que registra cada cobro. Con un precio mayor el backend responde 400.
 */
export const MAX_ARS_PRICE = 99_999_999;

/** Lo más que entra en la columna del precio en USD (numeric(10,2)): con más, el backend responde 409. */
export const MAX_USD_PRICE = 99_999_999.99;

/** Lo más que entra en las columnas de los límites (int de 32 bits): con más, el backend responde 409. */
export const MAX_PLAN_LIMIT = 2_147_483_647;

export const ARS_PRICE_MESSAGES = {
  format:
    "El precio en ARS debe ser un número entero de pesos, sin puntos, comas ni símbolos (ej. 49900).",
  min: "El precio en ARS debe ser de $ 1 o más. Si el plan no tiene precio, dejar el campo vacío.",
  max: `El precio en ARS no puede superar ${formatArsPrice(MAX_ARS_PRICE)}.`,
} as const;

export const USD_PRICE_MESSAGES = {
  required: "Ingresar un precio en USD (0 o más).",
  min: "El precio debe ser mayor o igual a 0",
  max: `El precio en USD no puede superar ${formatUsdPrice(MAX_USD_PRICE)}.`,
} as const;

export const LIMIT_MESSAGES = {
  required: "Ingresar un número, o tildar Ilimitado.",
  integer: "El límite debe ser un número entero.",
  min: "El límite no puede ser negativo. Para no poner tope, tildar Ilimitado.",
  max: `El límite no puede superar ${MAX_PLAN_LIMIT.toLocaleString("es-AR")}.`,
} as const;

/** Same rule as the backend's `ordersRequiredForModules`: KITCHEN, SALON and TABLES need ORDERS. */
export const MODULES_MESSAGES = {
  ordersRequired:
    "Comandas y cocina, Salón y Mesas y mozos necesitan Pedidos y caja. Incluir Pedidos y caja o quitar esos módulos.",
} as const;

export const SUPPORT_MESSAGES = {
  whatsappNeedsSupport:
    "El canal de WhatsApp es parte del soporte: elegí un nivel de soporte o destildá el canal directo.",
} as const;

const ARS_DIGITS_ONLY = /^\d+$/;

/**
 * Lo que se escribió en un campo de precio ARS, como número. Vacío = sin precio = null.
 * Solo se aceptan dígitos: con "50.000" o "1,5" no hay forma segura de saber si el punto o la coma
 * separan miles o decimales, y leerlos mal guardaría un precio mil veces menor sin avisar.
 * Lo que no son dígitos devuelve NaN.
 */
export function parseArsPriceInput(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return ARS_DIGITS_ONLY.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/** Mensaje de error de un precio ARS escrito, o undefined si es válido (o está vacío). */
export function getArsPriceError(text: string): string | undefined {
  const price = parseArsPriceInput(text);
  if (price === null) return undefined;
  if (Number.isNaN(price)) return ARS_PRICE_MESSAGES.format;
  if (price < 1) return ARS_PRICE_MESSAGES.min;
  if (price > MAX_ARS_PRICE) return ARS_PRICE_MESSAGES.max;
  return undefined;
}

/** Vacío = sin precio. Con valor: pesos enteros escritos solo con dígitos, de 1 en adelante. */
const arsPriceSchema = z
  .string({
    required_error: ARS_PRICE_MESSAGES.format,
    invalid_type_error: ARS_PRICE_MESSAGES.format,
  })
  .superRefine((text, ctx) => {
    const message = getArsPriceError(text);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  });

const usdPriceSchema = z
  .number({
    required_error: USD_PRICE_MESSAGES.required,
    invalid_type_error: USD_PRICE_MESSAGES.required,
  })
  .min(0, USD_PRICE_MESSAGES.min)
  .max(MAX_USD_PRICE, USD_PRICE_MESSAGES.max);

/**
 * Un límite vacío es `null` en el formulario (nunca 0: el campo reescribiría lo que se escribe).
 * Si es válido o no depende del tilde "Ilimitado", así que lo decide `refineLimits`.
 */
const limitSchema = z
  .number({ required_error: LIMIT_MESSAGES.required, invalid_type_error: LIMIT_MESSAGES.required })
  .nullable();

const planFieldsShape = {
  displayName: z
    .string()
    .min(1, "El nombre es requerido")
    .max(
      PLAN_DISPLAY_NAME_MAX_LENGTH,
      `El nombre no puede superar los ${PLAN_DISPLAY_NAME_MAX_LENGTH} caracteres`
    ),
  description: z
    .string()
    .min(1, "La descripción es requerida")
    .max(
      PLAN_DESCRIPTION_MAX_LENGTH,
      `La descripción no puede superar los ${PLAN_DESCRIPTION_MAX_LENGTH} caracteres`
    ),
  maxMenuItems: limitSchema,
  maxTables: limitSchema,
  maxEmployees: limitSchema,
  maxCategories: limitSchema,
  maxMenus: limitSchema,
  maxOptionGroups: limitSchema,
  maxPromotions: limitSchema,
  unlimitedMenuItems: z.boolean(),
  unlimitedTables: z.boolean(),
  unlimitedEmployees: z.boolean(),
  unlimitedCategories: z.boolean(),
  unlimitedMenus: z.boolean(),
  unlimitedOptionGroups: z.boolean(),
  unlimitedPromotions: z.boolean(),
  deliveryEnabled: z.boolean(),
  /**
   * The restaurants on the plan load the orders by hand: browse-only public menu, no online payments, no stock,
   * suppliers, staff users, customers or statistics. Any module list is valid with it (see `PlanDialog` for the warning
   * about KITCHEN, SALON and TABLES).
   */
  manualOrdersOnly: z.boolean(),
  /**
   * Modules the plan includes. Any subset is valid, including none (a plan with no modules: online
   * menu only), as long as KITCHEN, SALON and TABLES come with ORDERS (see `refineModules`).
   */
  includedModules: z.array(z.enum(PLAN_MODULES)),
  monthlyPriceUsd: usdPriceSchema,
  yearlyPriceUsd: usdPriceSchema,
  monthlyPriceArs: arsPriceSchema,
  yearlyPriceArs: arsPriceSchema,
  /**
   * Indefinido solo en edición, cuando el plan no trae el dato. Ahí el formulario no lo toca y
   * el guardado no lo manda, así que no cambia el estado del plan.
   */
  active: z.boolean().optional(),
  // Página de precios: lo que se anuncia del plan (no activa ni bloquea nada).
  recommended: z.boolean(),
  sellable: z.boolean(),
  /**
   * The codes of the catalog the plan lists on the pricing page. The catalog is editable (it comes from the
   * backend), so there is no fixed list to check against: a code the catalog no longer has is dropped when the
   * form opens and when it saves (see `buildPlanFields`), and the backend answers 400 to one it does not know.
   */
  pricingFeatures: z.array(z.string().min(1)).refine((codes) => new Set(codes).size === codes.length, {
    message: "Una función no puede repetirse.",
  }),
  supportOnboarding: z.enum(SUPPORT_CHOICE_VALUES),
  supportWhatsapp: z.boolean(),
  /** Vacío = la app de repartidores no se vende como extra. */
  deliveryAddonPriceArs: arsPriceSchema,
  /** Vacío = la facturación electrónica no se vende como extra. */
  invoicingAddonPriceArs: arsPriceSchema,
};

/** Cada límite y el tilde que lo deja sin tope. */
const LIMIT_FIELDS = [
  ["maxMenuItems", "unlimitedMenuItems"],
  ["maxTables", "unlimitedTables"],
  ["maxEmployees", "unlimitedEmployees"],
  ["maxCategories", "unlimitedCategories"],
  ["maxMenus", "unlimitedMenus"],
  ["maxOptionGroups", "unlimitedOptionGroups"],
  ["maxPromotions", "unlimitedPromotions"],
] as const;

function getLimitError(value: number | null): string | undefined {
  if (value === null) return LIMIT_MESSAGES.required;
  if (!Number.isInteger(value)) return LIMIT_MESSAGES.integer;
  if (value < 0) return LIMIT_MESSAGES.min;
  if (value > MAX_PLAN_LIMIT) return LIMIT_MESSAGES.max;
  return undefined;
}

/** Con "Ilimitado" tildado el número no se ve ni se manda (se manda -1): ahí no se valida. */
function refineLimits(
  values: Record<(typeof LIMIT_FIELDS)[number][number], number | boolean | null>,
  ctx: z.RefinementCtx
) {
  for (const [field, unlimitedField] of LIMIT_FIELDS) {
    if (values[unlimitedField]) continue;
    const message = getLimitError(values[field] as number | null);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message });
  }
}

/** Sin Pedidos y caja no puede haber cocina, salón ni mesas: el backend responde 400, así que no se envía. */
function refineModules(values: { includedModules: readonly string[] }, ctx: z.RefinementCtx) {
  if (isMissingOrdersModule(values.includedModules)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["includedModules"],
      message: MODULES_MESSAGES.ordersRequired,
    });
  }
}

/** El canal de WhatsApp es parte del soporte: sin soporte no puede estar tildado (el backend responde 400). */
function refineSupport(
  values: { supportOnboarding: string; supportWhatsapp: boolean },
  ctx: z.RefinementCtx
) {
  if (values.supportOnboarding === NO_SUPPORT && values.supportWhatsapp) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["supportWhatsapp"],
      message: SUPPORT_MESSAGES.whatsappNeedsSupport,
    });
  }
}

function refinePlan(
  values: Parameters<typeof refineLimits>[0] &
    Parameters<typeof refineModules>[0] &
    Parameters<typeof refineSupport>[0],
  ctx: z.RefinementCtx
) {
  refineLimits(values, ctx);
  refineModules(values, ctx);
  refineSupport(values, ctx);
}

/** Alta: el tipo de plan es obligatorio. */
export const createPlanSchema = z
  .object({
    planType: z.string().min(1, "El tipo de plan es requerido"),
    ...planFieldsShape,
  })
  .superRefine(refinePlan);

/**
 * Edición: el tipo de plan solo se muestra (no se puede cambiar), así que no se exige ni se manda.
 * El tipo sigue en los valores del formulario para mostrarlo, pero `buildUpdatePlanPayload` no lo copia.
 */
export const editPlanSchema = z
  .object({
    planType: z.string(),
    ...planFieldsShape,
  })
  .superRefine(refinePlan);

export type PlanFormValues = z.infer<typeof createPlanSchema>;
export type PlanFormMode = "create" | "edit";

export const getPlanFormSchema = (mode: PlanFormMode) =>
  mode === "edit" ? editPlanSchema : createPlanSchema;

/** En el formulario, "ilimitado" es un tilde aparte y el número queda en 0; en el backend es -1. */
const toFormLimit = (value: number | undefined): number =>
  value === undefined || value === -1 ? 0 : value;

/** Un precio ARS del plan, como texto del campo. Sin precio = vacío. */
const toArsPriceInput = (price: number | null | undefined): string =>
  price === null || price === undefined ? "" : String(price);

/**
 * Valores iniciales del formulario. Sin plan (alta): vacío, activo, con todos los módulos (como crea el backend), a la venta,
 * sin recomendar, con todas las funciones del catálogo de la página de precios, sin soporte y sin extras (ni la app de repartidores ni la facturación).
 * Con plan (edición): lo que trae el plan, incluido `active`, que solo cambia con el interruptor. Los módulos son los que
 * el formulario sabe mostrar, en orden; un plan que no trae la lista (un backend anterior, sin módulos) se muestra con todos incluidos.
 *
 * `catalogCodes` are the codes of the pricing-page catalog, if it was read already. The catalog is editable and comes over the
 * network: with it, a new plan starts with every function ticked and an existing one drops the codes the catalog no longer has
 * (a plan read before a function was deleted). Without it (not here yet, or it could not be read) a new plan starts with none
 * and an existing one keeps the plan's own: the form completes them when the catalog arrives.
 */
export function getPlanFormDefaults(plan?: Plan, catalogCodes?: readonly string[]): PlanFormValues {
  return {
    planType: plan?.planType ?? "",
    displayName: plan?.displayName ?? "",
    description: plan?.description ?? "",
    maxMenuItems: toFormLimit(plan?.maxMenuItems),
    maxTables: toFormLimit(plan?.maxTables),
    maxEmployees: toFormLimit(plan?.maxEmployees),
    maxCategories: toFormLimit(plan?.maxCategories),
    maxMenus: toFormLimit(plan?.maxMenus),
    maxOptionGroups: toFormLimit(plan?.maxOptionGroups),
    maxPromotions: toFormLimit(plan?.maxPromotions),
    unlimitedMenuItems: plan?.maxMenuItems === -1,
    unlimitedTables: plan?.maxTables === -1,
    unlimitedEmployees: plan?.maxEmployees === -1,
    unlimitedCategories: plan?.maxCategories === -1,
    unlimitedMenus: plan?.maxMenus === -1,
    unlimitedOptionGroups: plan?.maxOptionGroups === -1,
    unlimitedPromotions: plan?.maxPromotions === -1,
    deliveryEnabled: plan?.deliveryEnabled ?? false,
    manualOrdersOnly: plan?.manualOrdersOnly ?? false,
    includedModules: normalizePlanModules(plan?.includedModules) ?? [...PLAN_MODULES],
    monthlyPriceUsd: plan?.monthlyPriceUsd ?? 0,
    yearlyPriceUsd: plan?.yearlyPriceUsd ?? 0,
    monthlyPriceArs: toArsPriceInput(plan?.monthlyPriceArs),
    yearlyPriceArs: toArsPriceInput(plan?.yearlyPriceArs),
    active: plan ? plan.active : true,
    recommended: plan?.recommended ?? false,
    sellable: plan?.sellable ?? true,
    pricingFeatures: initialPricingFeatures(plan, catalogCodes),
    supportOnboarding: toSupportChoice(plan?.supportOnboarding),
    supportWhatsapp: plan?.supportWhatsapp ?? false,
    deliveryAddonPriceArs: toArsPriceInput(plan?.deliveryAddonPriceArs),
    invoicingAddonPriceArs: toArsPriceInput(plan?.invoicingAddonPriceArs),
  };
}

/** The functions ticked when the form opens (a fresh array: the form edits it). */
function initialPricingFeatures(plan: Plan | undefined, catalogCodes: readonly string[] | undefined): string[] {
  if (!plan) return catalogCodes ? [...catalogCodes] : [];
  const listed = plan.pricingFeatures ?? [];
  return catalogCodes ? keepCatalogCodes(listed, catalogCodes) : [...listed];
}

/**
 * Con "Ilimitado" tildado, -1. Si no, el número, que el esquema ya validó (entero, de 0 en adelante):
 * un límite vacío no pasa la validación, así que aquí nunca llega `null`.
 */
const toLimit = (value: number | null, unlimited: boolean): number =>
  unlimited ? -1 : (value as number);

/** What the payload builders need besides the form values. */
export type PlanPayloadOptions = {
  /**
   * The codes of the pricing-page catalog, in its order, or `undefined` when it could not be read. The ticked
   * functions are sent in that order and only if the catalog still has them. Without the catalog the list is
   * left out: an update keeps the plan's list, a create takes the whole catalog (the backend's default).
   */
  catalogCodes?: readonly string[];
  /**
   * The codes the plans below already list. The page shows each plan with everything the ones under it list plus its own
   * lines, so the plan stores only what it adds and these are left out of its list.
   */
  coveredCodes?: ReadonlySet<string>;
};

/** Campos que comparten el alta y la edición. */
function buildPlanFields(values: PlanFormValues, { catalogCodes, coveredCodes }: PlanPayloadOptions) {
  return {
    displayName: values.displayName,
    description: values.description,
    maxMenuItems: toLimit(values.maxMenuItems, values.unlimitedMenuItems),
    maxTables: toLimit(values.maxTables, values.unlimitedTables),
    maxEmployees: toLimit(values.maxEmployees, values.unlimitedEmployees),
    maxCategories: toLimit(values.maxCategories, values.unlimitedCategories),
    maxMenus: toLimit(values.maxMenus, values.unlimitedMenus),
    maxOptionGroups: toLimit(values.maxOptionGroups, values.unlimitedOptionGroups),
    maxPromotions: toLimit(values.maxPromotions, values.unlimitedPromotions),
    deliveryEnabled: values.deliveryEnabled,
    manualOrdersOnly: values.manualOrdersOnly,
    monthlyPriceUsd: values.monthlyPriceUsd,
    yearlyPriceUsd: values.yearlyPriceUsd,
    monthlyPriceArs: parseArsPriceInput(values.monthlyPriceArs),
    yearlyPriceArs: parseArsPriceInput(values.yearlyPriceArs),
    ...buildPricingPageFields(values, catalogCodes, coveredCodes),
  };
}

/**
 * Lo que dice la página de precios. `supportOnboarding: null` (sin soporte), `deliveryAddonPriceArs: null` y
 * `invoicingAddonPriceArs: null` (sin extra) viajan siempre: en un PUT son la orden de borrar. WhatsApp nunca viaja
 * tildado sin soporte.
 */
function buildPricingPageFields(
  values: PlanFormValues,
  catalogCodes: readonly string[] | undefined,
  coveredCodes: ReadonlySet<string> | undefined
) {
  const supportOnboarding = fromSupportChoice(values.supportOnboarding);
  return {
    recommended: values.recommended,
    sellable: values.sellable,
    // Only what the plan adds: what the plans below already list is inherited, so it is not stored again
    ...(catalogCodes
      ? { pricingFeatures: keepCatalogCodes(values.pricingFeatures, catalogCodes).filter((code) => !coveredCodes?.has(code)) }
      : {}),
    supportOnboarding,
    supportWhatsapp: supportOnboarding === null ? false : values.supportWhatsapp,
    deliveryAddonPriceArs: parseArsPriceInput(values.deliveryAddonPriceArs),
    invoicingAddonPriceArs: parseArsPriceInput(values.invoicingAddonPriceArs),
  };
}

/**
 * Si el formulario de edición tiene otros módulos que los que tenía el plan al abrirlo. Alcanza con
 * comparar las listas en orden: las dos salen de `toCanonicalPlanModules`. Tocar un interruptor y
 * volver a dejarlo como estaba no cuenta.
 */
export function haveModulesChanged(values: PlanFormValues, plan: Plan): boolean {
  const initial = getPlanFormDefaults(plan).includedModules;
  const current = toCanonicalPlanModules(values.includedModules);
  return initial.length !== current.length || initial.some((module, index) => module !== current[index]);
}

/**
 * Cuerpo de POST /plans: incluye el tipo de plan y los módulos (en orden, sin repetidos; una lista
 * vacía se manda tal cual: un plan sin módulos).
 */
export function buildCreatePlanPayload(values: PlanFormValues, options: PlanPayloadOptions = {}): CreatePlanDto {
  return {
    // The select only offers PLAN_TYPES, and the backend validates the value anyway.
    planType: values.planType as CreatePlanDto["planType"],
    ...buildPlanFields(values, options),
    includedModules: toCanonicalPlanModules(values.includedModules),
    active: values.active ?? true,
  };
}

/**
 * Cuerpo de PUT /plans/:id. Nunca lleva `planType` (el backend responde 400 si llega) y solo lleva
 * `active` si el formulario lo tiene, para que guardar no cambie el estado de un plan sin dato.
 * Un precio ARS vacío viaja como null: el backend lo interpreta como "borrar el precio".
 *
 * `includedModules` reemplaza la lista entera en el backend, y el formulario solo conoce los módulos
 * que sabe mostrar. Por eso solo viaja si se tocó el grupo (`modulesTouched`, ver `haveModulesChanged`):
 * guardar un precio no debe tocar los módulos del plan, ni los que esta pantalla no conoce ni los de
 * un plan que no trajo la lista. Cuando viaja es la lista completa, en orden; `[]` es un plan sin módulos.
 *
 * `pricingFeatures` also replaces the whole list, and the form only knows it if it could read the function catalog:
 * without `catalogCodes` it does not travel and the plan keeps its own (see `PlanPayloadOptions`).
 */
export function buildUpdatePlanPayload(
  values: PlanFormValues,
  { modulesTouched = false, ...options }: { modulesTouched?: boolean } & PlanPayloadOptions = {}
): UpdatePlanPayload {
  return {
    ...buildPlanFields(values, options),
    ...(modulesTouched ? { includedModules: toCanonicalPlanModules(values.includedModules) } : {}),
    ...(values.active === undefined ? {} : { active: values.active }),
  };
}
