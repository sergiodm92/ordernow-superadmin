import { describe, expect, it } from "vitest";
import {
  AMENITIES,
  DETAIL_BLOCK_LABELS,
  NOTIFICATION_PREFERENCES,
  checkoutModeLabel,
  establishmentDetailPath,
  floorPlanLabel,
  formatDate,
  formatDateTime,
  formatMoney,
  gatewayModeLabel,
  gatewayStatus,
  ingredientModeLabel,
  languageLabel,
  parseDetailTab,
  parseEstablishmentId,
  phoneHref,
  planTypeLabel,
  safeHttpUrl,
  subscriptionStatusTone,
  unavailableBlocks,
  unavailableNotice,
  usageMeter,
} from "@/modules/admin/utils/establishmentDetail";

describe("parseEstablishmentId", () => {
  it("acepta un entero positivo", () => {
    expect(parseEstablishmentId("12")).toBe(12);
    expect(parseEstablishmentId("1")).toBe(1);
  });

  it.each(["abc", "0", "-3", "1.5", "1e3", "007", " 12", "12 ", "", "12abc", "0x10"])("rechaza %j", (raw) => {
    expect(parseEstablishmentId(raw)).toBeNull();
  });

  it("rechaza lo que no es un texto (sin parámetro, o varios segmentos)", () => {
    expect(parseEstablishmentId(undefined)).toBeNull();
    expect(parseEstablishmentId(null)).toBeNull();
    expect(parseEstablishmentId(["1", "2"])).toBeNull();
  });

  it("rechaza un entero que no se puede representar sin perder precisión", () => {
    expect(parseEstablishmentId("99999999999999999999")).toBeNull();
  });
});

describe("establishmentDetailPath", () => {
  it("arma la ruta del detalle", () => {
    expect(establishmentDetailPath(7)).toBe("/dashboard/establishments/7");
  });
});

describe("parseDetailTab", () => {
  it("devuelve la pestaña pedida y cae en Resumen con cualquier otro valor", () => {
    expect(parseDetailTab("equipo")).toBe("equipo");
    expect(parseDetailTab("configuracion")).toBe("configuracion");
    expect(parseDetailTab("suscripcion")).toBe("suscripcion");
    expect(parseDetailTab("resumen")).toBe("resumen");
    expect(parseDetailTab("otra")).toBe("resumen");
    expect(parseDetailTab(null)).toBe("resumen");
    expect(parseDetailTab(undefined)).toBe("resumen");
  });
});

describe("usageMeter", () => {
  it("muestra el uso como «usado / límite» y el porcentaje", () => {
    const meter = usageMeter(12, 100);
    expect(meter).toMatchObject({ used: 12, limit: 100, unlimited: false, percent: 12, tone: "ok", over: false, text: "12 / 100" });
  });

  it("queda en tono normal hasta justo antes del 80 %", () => {
    expect(usageMeter(79, 100).tone).toBe("ok");
    expect(usageMeter(39, 50).tone).toBe("ok");
  });

  it("pasa a advertencia desde el 80 %", () => {
    expect(usageMeter(80, 100).tone).toBe("warning");
    expect(usageMeter(40, 50).tone).toBe("warning");
    expect(usageMeter(99, 100).tone).toBe("warning");
  });

  it("pasa a peligro desde el 100 %, con o sin exceso", () => {
    expect(usageMeter(100, 100)).toMatchObject({ tone: "danger", percent: 100, over: false });
    expect(usageMeter(130, 100)).toMatchObject({ tone: "danger", percent: 100, over: true });
  });

  it("decide el tono con la proporción exacta, no con el porcentaje redondeado", () => {
    // 79,6 % se redondea a 80, pero todavía no llegó al umbral
    expect(usageMeter(398, 500)).toMatchObject({ percent: 80, tone: "ok" });
  });

  it("-1 es ilimitado: sin porcentaje, sin tope y nunca en advertencia", () => {
    const meter = usageMeter(5000, -1);
    expect(meter).toMatchObject({ unlimited: true, limit: null, percent: null, tone: "ok", over: false });
    expect(meter.text).toBe("5.000 · Ilimitado");
    expect(meter.valueText).toContain("sin límite");
  });

  it("cualquier límite negativo se lee como ilimitado", () => {
    expect(usageMeter(3, -5).unlimited).toBe(true);
  });

  it("un límite de 0 solo es un problema si ya se usa algo", () => {
    expect(usageMeter(0, 0)).toMatchObject({ tone: "ok", percent: 0, over: false });
    expect(usageMeter(2, 0)).toMatchObject({ tone: "danger", percent: 100, over: true });
  });

  it("no se rompe con números raros", () => {
    expect(usageMeter(Number.NaN, 10)).toMatchObject({ used: 0, percent: 0 });
    expect(usageMeter(-4, 10).used).toBe(0);
    expect(usageMeter(3, Number.NaN).unlimited).toBe(true);
  });

  it("separa los miles como en es-AR y describe el valor para un lector de pantalla", () => {
    const meter = usageMeter(1500, 5000);
    expect(meter.text).toBe("1.500 / 5.000");
    expect(meter.valueText).toBe("1.500 de 5.000 (30 %)");
  });
});

describe("avisos de bloques que no cargaron", () => {
  it("nombra cada bloque una vez y en un orden fijo", () => {
    expect(unavailableBlocks(["payments: unavailable", "plan: unavailable", "plan: unavailable"])).toEqual(["plan", "payments"]);
  });

  it("ignora lo que no es un bloque conocido", () => {
    expect(unavailableBlocks(["algo: unavailable", ""])).toEqual([]);
  });

  it("arma la frase con los nombres en español", () => {
    expect(unavailableNotice(["plan: unavailable", "payments: unavailable"])).toBe(
      "Algunos datos no se pudieron cargar: Plan, Pagos."
    );
  });

  it("cada bloque tiene su nombre en español", () => {
    expect(DETAIL_BLOCK_LABELS).toEqual({
      counts: "Cantidades",
      plan: "Plan",
      settings: "Configuración",
      payments: "Pagos",
      activity: "Actividad",
    });
  });

  it("si el backend avisa de un bloque que el panel no conoce, la frase no lista nombres", () => {
    expect(unavailableNotice(["algo: unavailable"])).toBe("Algunos datos no se pudieron cargar.");
  });
});

describe("safeHttpUrl", () => {
  it("devuelve la URL normalizada si es http o https", () => {
    expect(safeHttpUrl("https://laparrilla.example.com")).toBe("https://laparrilla.example.com/");
    expect(safeHttpUrl("  http://x.example.com/menu?a=1 ")).toBe("http://x.example.com/menu?a=1");
    expect(safeHttpUrl("HTTPS://Example.com/Carta")).toBe("https://example.com/Carta");
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "ftp://example.com",
    "file:///etc/passwd",
    "vbscript:msgbox(1)",
    "www.example.com",
    "example.com",
    "//example.com",
    "https://",
    "no es una url",
    "",
    "   ",
  ])("devuelve null para %j", (value) => {
    expect(safeHttpUrl(value)).toBeNull();
  });

  it("devuelve null sin valor", () => {
    expect(safeHttpUrl(null)).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });
});

describe("phoneHref", () => {
  it("deja solo dígitos y el «+»", () => {
    expect(phoneHref("+54 (221) 456-7890")).toBe("tel:+542214567890");
  });

  it("devuelve null si no hay nada que marcar", () => {
    expect(phoneHref("sin teléfono")).toBeNull();
    expect(phoneHref("")).toBeNull();
    expect(phoneHref(null)).toBeNull();
  });
});

describe("formatMoney", () => {
  it("formatea en la moneda indicada al estilo argentino", () => {
    expect(formatMoney(1284500.5, "ARS")).toBe("$ 1.284.500,50");
    expect(formatMoney(0, "ARS")).toBe("$ 0,00");
  });

  it("acepta otras monedas y el código en minúsculas", () => {
    expect(formatMoney(18420.9, "USD")).toMatch(/18\.420,90/);
    expect(formatMoney(18420.9, "usd")).toMatch(/18\.420,90/);
  });

  it("sin moneda muestra solo el número, sin símbolo", () => {
    expect(formatMoney(1234.5, null)).toBe("1.234,5");
    expect(formatMoney(1234.5, undefined)).toBe("1.234,5");
    expect(formatMoney(1234.5, "  ")).toBe("1.234,5");
  });

  it("con una moneda que Intl no conoce muestra el número y el código", () => {
    expect(formatMoney(1500, "PESOS")).toBe("1.500 PESOS");
    expect(formatMoney(1500, "??")).toBe("1.500 ??");
  });

  it("un importe que no es un número válido se muestra como raya", () => {
    expect(formatMoney(Number.NaN, "ARS")).toBe("—");
    expect(formatMoney(Number.POSITIVE_INFINITY, null)).toBe("—");
  });
});

describe("fechas", () => {
  it("formatDate escribe la fecha larga en español", () => {
    expect(formatDate("2026-03-10T15:00:00.000Z")).toBe("10 de marzo de 2026");
  });

  it("formatDate y formatDateTime devuelven una raya sin fecha válida", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("nope")).toBe("—");
    expect(formatDateTime(undefined)).toBe("—");
    expect(formatDateTime("nope")).toBe("—");
  });

  it("formatDateTime usa la zona horaria del local cuando es válida", () => {
    expect(formatDateTime("2026-12-01T03:20:00.000Z", "America/Argentina/Buenos_Aires")).toBe("01/12/2026, 00:20");
    expect(formatDateTime("2026-12-01T03:20:00.000Z", "UTC")).toBe("01/12/2026, 03:20");
  });

  it("formatDateTime no se rompe con una zona horaria que no existe", () => {
    expect(formatDateTime("2026-12-01T03:20:00.000Z", "Marte/Olimpo")).toMatch(/^\d{2}\/\d{2}\/2026, \d{2}:\d{2}$/);
  });
});

describe("etiquetas", () => {
  it("traduce el modo de cobro y deja pasar uno desconocido", () => {
    expect(checkoutModeLabel("PRE_PAID")).toMatch(/Pago anticipado/);
    expect(checkoutModeLabel("POST_PAID")).toMatch(/Pago al final/);
    expect(checkoutModeLabel("OTRO")).toBe("OTRO");
  });

  it("traduce el modo de ingredientes y el idioma", () => {
    expect(ingredientModeLabel("NONE")).toBe("Sin ingredientes");
    expect(ingredientModeLabel("BASIC")).toMatch(/^Básico/);
    expect(ingredientModeLabel("FULL")).toMatch(/^Completo/);
    expect(ingredientModeLabel("X")).toBe("X");
    expect(languageLabel("es")).toBe("Español");
    expect(languageLabel("EN")).toBe("Inglés");
    expect(languageLabel("fr")).toBe("fr");
  });

  it("nombra un plan cuando solo se conoce su tipo", () => {
    expect(planTypeLabel("FREE")).toBe("Free");
    expect(planTypeLabel("LIGHT")).toBe("Light");
    expect(planTypeLabel("ENTERPRISE")).toBe("Enterprise");
    expect(planTypeLabel("NUEVO")).toBe("NUEVO");
  });

  it("nombra una zona por su etiqueta, su piso o, sin nada, con un texto de reserva", () => {
    expect(floorPlanLabel({ floor: 1, label: " Terraza " })).toBe("Terraza");
    expect(floorPlanLabel({ floor: 2, label: undefined })).toBe("Piso 2");
    expect(floorPlanLabel({ floor: 0, label: "" })).toBe("Piso 0");
    expect(floorPlanLabel({ floor: null, label: undefined })).toBe("Sin nombre");
  });

  it("el tono de la suscripción solo es bueno en ACTIVE", () => {
    expect(subscriptionStatusTone("ACTIVE")).toBe("success");
    expect(subscriptionStatusTone("PAST_DUE")).toBe("warning");
    expect(subscriptionStatusTone("SUSPENDED")).toBe("warning");
    expect(subscriptionStatusTone("EXPIRED")).toBe("danger");
    expect(subscriptionStatusTone("CANCELED")).toBe("neutral");
  });

  it("los servicios y los avisos cubren los campos del establecimiento", () => {
    expect(AMENITIES.map((item) => item.key)).toEqual(["hasWifi", "hasParking", "acceptsCards", "acceptsReservations"]);
    expect(NOTIFICATION_PREFERENCES.map((item) => item.key)).toEqual([
      "notifyNewOrders",
      "notifyCancelledOrders",
      "notifyReservations",
      "notifyLowStock",
      "notifyDailyReports",
    ]);
  });
});

describe("pasarelas de pago", () => {
  it("«Reconectar» gana sobre cualquier otro estado", () => {
    expect(gatewayStatus({ connected: true, needsReconnect: true })).toEqual({ tone: "warning", label: "Reconectar" });
    expect(gatewayStatus({ connected: false, needsReconnect: true })).toEqual({ tone: "warning", label: "Reconectar" });
  });

  it("conectada es verde y desconectada es neutra", () => {
    expect(gatewayStatus({ connected: true, needsReconnect: false })).toEqual({ tone: "success", label: "Conectado" });
    expect(gatewayStatus({ connected: false, needsReconnect: false })).toEqual({ tone: "neutral", label: "No conectado" });
  });

  it("el modo es Producción, Pruebas o nada", () => {
    expect(gatewayModeLabel({ liveMode: true })).toBe("Producción");
    expect(gatewayModeLabel({ liveMode: false })).toBe("Pruebas");
    expect(gatewayModeLabel({ liveMode: null })).toBeNull();
  });
});
