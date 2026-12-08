import type { StatusPillTone } from "@/components/common/StatusPill";
import type { PlatformDetailEstablishment, PlatformDetailGateway, PlatformDetailSettings } from "../types/establishment";

// Pure helpers of the establishment detail page: what the backend sends, turned into what the page says.

/** The route of the list the detail page hangs from. */
export const ESTABLISHMENTS_PATH = "/dashboard/establishments";

export const establishmentDetailPath = (id: number): string => `${ESTABLISHMENTS_PATH}/${id}`;

/**
 * The establishment id of the URL, or null when it is not a positive integer (`abc`, `0`, `-3`, `1.5`, `1e3`,
 * a list of segments): the page then says "not found" without asking the backend.
 */
export const parseEstablishmentId = (raw: string | string[] | null | undefined): number | null => {
  if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
};

// ---- Tabs (kept in the URL: ?tab=equipo) ----

export const DETAIL_TABS = ["resumen", "equipo", "suscripcion", "configuracion"] as const;
export type DetailTab = (typeof DETAIL_TABS)[number];
export const DEFAULT_DETAIL_TAB: DetailTab = "resumen";

/** The tab the query string asks for; anything unknown falls back to the first one. */
export const parseDetailTab = (raw: string | null | undefined): DetailTab =>
  DETAIL_TABS.find((tab) => tab === raw) ?? DEFAULT_DETAIL_TAB;

// ---- Blocks that may not have loaded ----

/** The blocks of the detail that are read apart from the establishment itself, in the order the notice names them. */
export const DETAIL_BLOCKS = ["counts", "plan", "settings", "payments", "activity"] as const;
export type DetailBlock = (typeof DETAIL_BLOCKS)[number];

export const DETAIL_BLOCK_LABELS: Record<DetailBlock, string> = {
  counts: "Cantidades",
  plan: "Plan",
  settings: "Configuración",
  payments: "Pagos",
  activity: "Actividad",
};

/** The blocks the backend's `warnings` name (`"payments: unavailable"`), once each and in a fixed order. Unknown entries are ignored. */
export const unavailableBlocks = (warnings: readonly string[]): DetailBlock[] => {
  const named = new Set(warnings.map((warning) => warning.split(":")[0].trim()));
  return DETAIL_BLOCKS.filter((block) => named.has(block));
};

/** The line of the warning notice: which blocks did not load, in Spanish. */
export const unavailableNotice = (warnings: readonly string[]): string => {
  const labels = unavailableBlocks(warnings).map((block) => DETAIL_BLOCK_LABELS[block]);
  return labels.length > 0
    ? `Algunos datos no se pudieron cargar: ${labels.join(", ")}.`
    : "Algunos datos no se pudieron cargar.";
};

// ---- Plan usage against its limits ----

export const PLAN_USAGE_KEYS = ["menuItems", "tables", "employees", "categories", "optionGroups", "promotions"] as const;
export type PlanUsageKey = (typeof PLAN_USAGE_KEYS)[number];

export const PLAN_USAGE_LABELS: Record<PlanUsageKey, string> = {
  menuItems: "Productos",
  tables: "Mesas",
  employees: "Empleados",
  categories: "Categorías",
  optionGroups: "Grupos de opciones",
  promotions: "Promociones",
};

/** The backend's value for "this plan has no cap". */
export const UNLIMITED_LIMIT = -1;

const WARNING_RATIO = 0.8;

export type UsageTone = "ok" | "warning" | "danger";

export interface UsageMeter {
  used: number;
  /** null when the plan has no cap. */
  limit: number | null;
  unlimited: boolean;
  /** Share of the limit that is used, 0 to 100 (an overuse is shown as 100: the bar cannot be fuller). null when unlimited. */
  percent: number | null;
  tone: UsageTone;
  /** More is used than the limit allows (the plan lapsed to a smaller one, or the limit was lowered). */
  over: boolean;
  /** "12 / 100", or "12 · Ilimitado". */
  text: string;
  /** What a screen reader says: "12 de 100 (12 %)", "12, sin límite". */
  valueText: string;
}

export const formatInteger = (value: number): string => new Intl.NumberFormat("es-AR").format(value);

/**
 * How much of a limit is used. `-1` (or any negative) is unlimited: no percentage, never a warning. 80 % or
 * more is a warning, 100 % or more is danger. A limit of 0 (the feature is not in the plan) is only a problem
 * when something is used anyway.
 */
export const usageMeter = (used: number, limit: number): UsageMeter => {
  const safeUsed = Number.isFinite(used) ? Math.max(0, used) : 0;

  if (!Number.isFinite(limit) || limit < 0) {
    return {
      used: safeUsed,
      limit: null,
      unlimited: true,
      percent: null,
      over: false,
      tone: "ok",
      text: `${formatInteger(safeUsed)} · Ilimitado`,
      valueText: `${formatInteger(safeUsed)}, sin límite`,
    };
  }

  const ratio = limit === 0 ? (safeUsed > 0 ? Infinity : 0) : safeUsed / limit;
  const percent = Math.min(100, Math.round(ratio * 100));
  const tone: UsageTone = ratio >= 1 ? "danger" : ratio >= WARNING_RATIO ? "warning" : "ok";

  return {
    used: safeUsed,
    limit,
    unlimited: false,
    percent,
    over: safeUsed > limit,
    tone,
    text: `${formatInteger(safeUsed)} / ${formatInteger(limit)}`,
    valueText: `${formatInteger(safeUsed)} de ${formatInteger(limit)} (${percent} %)`,
  };
};

const PLAN_TYPE_LABELS: Record<string, string> = { FREE: "Free", LIGHT: "Light", BASIC: "Basic", PRO: "Pro", ENTERPRISE: "Enterprise" };

/** The name of a plan tier when only its type is known (the effective plan comes without a display name). */
export const planTypeLabel = (planType: string): string => PLAN_TYPE_LABELS[planType] ?? planType;

// ---- Safe links and images ----

/**
 * The URL when it is an absolute http(s) one, normalized; null for anything else (`javascript:`, `data:`,
 * a bare `www.example.com`, text). What comes from an establishment is typed by its owner: only http(s)
 * is ever turned into a link or an image.
 */
export const safeHttpUrl = (value: string | null | undefined): string | null => {
  const text = value?.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname ? url.href : null;
  } catch {
    return null;
  }
};

/** A `tel:` target with only what a dialer takes (digits, `+`), or null when there is nothing to dial. */
export const phoneHref = (phone: string | null | undefined): string | null => {
  const digits = phone?.replace(/[^\d+]/g, "") ?? "";
  return /\d/.test(digits) ? `tel:${digits}` : null;
};

// ---- Numbers and dates ----

const NBSP = / /g;

const plainNumber = (amount: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(amount).replace(NBSP, " ");

/**
 * An amount in `currency` the way Argentina writes it ("$ 12.500,50"). With no currency (the settings did not
 * load), or one `Intl` does not know, the number is shown on its own, followed by the code when there is one.
 */
export const formatMoney = (amount: number, currency: string | null | undefined): string => {
  if (!Number.isFinite(amount)) return "—";
  const code = currency?.trim().toUpperCase();
  if (code) {
    try {
      return new Intl.NumberFormat("es-AR", { style: "currency", currency: code }).format(amount).replace(NBSP, " ");
    } catch {
      return `${plainNumber(amount)} ${code}`;
    }
  }
  return plainNumber(amount);
};

const parseDate = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "1 de diciembre de 2026", or "—" when there is no (valid) date. */
export const formatDate = (iso: string | null | undefined): string => {
  const date = parseDate(iso);
  return date ? date.toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" }) : "—";
};

/** "01/12/2026, 14:05" in `timeZone` (an IANA name) when it is a valid one, else in the browser's. "—" without a date. */
export const formatDateTime = (iso: string | null | undefined, timeZone?: string | null): string => {
  const date = parseDate(iso);
  if (!date) return "—";
  const options: Intl.DateTimeFormatOptions = {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  };
  try {
    return new Intl.DateTimeFormat("es-AR", timeZone ? { ...options, timeZone } : options).format(date);
  } catch {
    return new Intl.DateTimeFormat("es-AR", options).format(date);
  }
};

// ---- Labels ----

export const CHECKOUT_MODE_LABELS: Record<PlatformDetailEstablishment["checkoutMode"], string> = {
  PRE_PAID: "Pago anticipado: el cliente paga al pedir",
  POST_PAID: "Pago al final: cuenta abierta",
};

export const checkoutModeLabel = (mode: string): string => CHECKOUT_MODE_LABELS[mode as PlatformDetailEstablishment["checkoutMode"]] ?? mode;

const INGREDIENT_MODE_LABELS: Record<PlatformDetailSettings["ingredientMode"], string> = {
  NONE: "Sin ingredientes",
  BASIC: "Básico: receta con cantidades opcionales",
  FULL: "Completo: receta con todas las cantidades",
};

export const ingredientModeLabel = (mode: string): string => INGREDIENT_MODE_LABELS[mode as PlatformDetailSettings["ingredientMode"]] ?? mode;

const LANGUAGE_LABELS: Record<string, string> = { es: "Español", en: "Inglés", pt: "Portugués" };

export const languageLabel = (language: string): string => LANGUAGE_LABELS[language.toLowerCase()] ?? language;

export interface FlagItem<K extends string> {
  key: K;
  label: string;
}

/** What the venue offers, as yes/no pills. */
export const AMENITIES: readonly FlagItem<"hasWifi" | "hasParking" | "acceptsCards" | "acceptsReservations">[] = [
  { key: "hasWifi", label: "WiFi" },
  { key: "hasParking", label: "Estacionamiento" },
  { key: "acceptsCards", label: "Acepta tarjetas" },
  { key: "acceptsReservations", label: "Acepta reservas" },
];

/** The alerts the establishment chose to receive, as on/off pills. */
export const NOTIFICATION_PREFERENCES: readonly FlagItem<
  "notifyNewOrders" | "notifyCancelledOrders" | "notifyReservations" | "notifyLowStock" | "notifyDailyReports"
>[] = [
  { key: "notifyNewOrders", label: "Nuevos pedidos" },
  { key: "notifyCancelledOrders", label: "Pedidos cancelados" },
  { key: "notifyReservations", label: "Reservas" },
  { key: "notifyLowStock", label: "Stock bajo" },
  { key: "notifyDailyReports", label: "Reportes diarios" },
];

type FloorPlan = PlatformDetailEstablishment["floorPlans"][number];

/** The name of a zone (floor plan): its label, else its floor, else a placeholder. */
export const floorPlanLabel = (plan: Pick<FloorPlan, "floor" | "label">): string => {
  const label = plan.label?.trim();
  if (label) return label;
  return plan.floor != null ? `Piso ${plan.floor}` : "Sin nombre";
};

/** The tone of a subscription state: only ACTIVE is good standing. */
export const subscriptionStatusTone = (status: string): StatusPillTone => {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "PAST_DUE":
    case "SUSPENDED":
      return "warning";
    case "EXPIRED":
      return "danger";
    default:
      return "neutral";
  }
};

export interface GatewayStatus {
  tone: StatusPillTone;
  label: string;
}

/** "Reconectar" wins over everything: the connection exists but no longer works. */
export const gatewayStatus = (gateway: Pick<PlatformDetailGateway, "connected" | "needsReconnect">): GatewayStatus => {
  if (gateway.needsReconnect) return { tone: "warning", label: "Reconectar" };
  if (gateway.connected) return { tone: "success", label: "Conectado" };
  return { tone: "neutral", label: "No conectado" };
};

/** "Producción" or "Pruebas"; null when the gateway does not say (not connected). */
export const gatewayModeLabel = (gateway: Pick<PlatformDetailGateway, "liveMode">): string | null =>
  gateway.liveMode === true ? "Producción" : gateway.liveMode === false ? "Pruebas" : null;
