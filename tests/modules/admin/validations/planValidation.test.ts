import { describe, expect, it } from "vitest";
import {
  ARS_PRICE_MESSAGES,
  LIMIT_MESSAGES,
  MAX_ARS_PRICE,
  MODULES_MESSAGES,
  MAX_PLAN_LIMIT,
  MAX_USD_PRICE,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_DISPLAY_NAME_MAX_LENGTH,
  PLAN_TYPES,
  type PlanFormValues,
  SUPPORT_MESSAGES,
  USD_PRICE_MESSAGES,
  buildCreatePlanPayload,
  buildUpdatePlanPayload,
  createPlanSchema,
  editPlanSchema,
  getArsPriceError,
  getPlanFormDefaults,
  getPlanFormSchema,
  haveModulesChanged,
  parseArsPriceInput,
} from "@/modules/admin/validations/planValidation";
import type { Plan } from "@/modules/admin/types/plan";
import { PLAN_MODULES } from "@/modules/admin/utils/planModules";
import { makePlan } from "../../../helpers/plans";

/** The codes of the catalog the nine lines start with. */
const CATALOG = ["QR", "KITCHEN", "TABLES", "OPTIONS", "PROMOTIONS", "PAYMENTS", "BRAND", "ACCOUNTS", "SPLIT"];

const makeValues = (overrides: Partial<PlanFormValues> = {}): PlanFormValues => ({
  ...getPlanFormDefaults(),
  planType: "PRO",
  displayName: "Pro",
  description: "Plan profesional",
  ...overrides,
});

/** Mensajes de error de un parseo, por campo. */
const errorsOf = (
  schema: ReturnType<typeof getPlanFormSchema>,
  values: unknown
): Record<string, string> => {
  const result = schema.safeParse(values);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]));
};

describe("parseArsPriceInput", () => {
  it("lee los dígitos como pesos enteros", () => {
    expect(parseArsPriceInput("49900")).toBe(49900);
    expect(parseArsPriceInput("1")).toBe(1);
    expect(parseArsPriceInput("0050000")).toBe(50000);
  });

  it("ignora los espacios de los costados", () => {
    expect(parseArsPriceInput("  49900 ")).toBe(49900);
  });

  it("vacío o solo espacios es null: sin precio", () => {
    expect(parseArsPriceInput("")).toBeNull();
    expect(parseArsPriceInput("   ")).toBeNull();
  });

  // Con type=number, "50.000" se leía 50: el punto o la coma de miles se tomaba por decimal.
  it.each(["50.000", "1.000.000", "10,000", "50.000,00", "49.5", "$ 50.000", "-500", "1e3", "12 000", "abc"])(
    "devuelve NaN para %s en vez de adivinar qué quiso decir el punto o la coma",
    (text) => {
      expect(parseArsPriceInput(text)).toBeNaN();
    }
  );
});

describe("getArsPriceError", () => {
  it("no marca error en un precio válido ni en un campo vacío", () => {
    expect(getArsPriceError("49900")).toBeUndefined();
    expect(getArsPriceError("")).toBeUndefined();
    expect(getArsPriceError(String(MAX_ARS_PRICE))).toBeUndefined();
  });

  it("explica cada caso con su mensaje", () => {
    expect(getArsPriceError("50.000")).toBe(ARS_PRICE_MESSAGES.format);
    expect(getArsPriceError("0")).toBe(ARS_PRICE_MESSAGES.min);
    expect(getArsPriceError(String(MAX_ARS_PRICE + 1))).toBe(ARS_PRICE_MESSAGES.max);
  });

  it("un número larguísimo no pasa por 'válido' ni revienta", () => {
    expect(getArsPriceError("9".repeat(400))).toBe(ARS_PRICE_MESSAGES.max);
  });
});

describe("precios en ARS del esquema", () => {
  it("acepta un entero de 1 en adelante, escrito solo con dígitos", () => {
    for (const price of ["1", "29900", "299000", String(MAX_ARS_PRICE)]) {
      expect(
        createPlanSchema.safeParse(makeValues({ monthlyPriceArs: price, yearlyPriceArs: price })).success
      ).toBe(true);
    }
  });

  it("acepta el campo vacío: vacío significa sin precio", () => {
    const result = createPlanSchema.safeParse(makeValues({ monthlyPriceArs: "", yearlyPriceArs: "" }));
    expect(result.success).toBe(true);
  });

  it("rechaza los decimales con un mensaje claro", () => {
    const errors = errorsOf(createPlanSchema, makeValues({ monthlyPriceArs: "49.5" }));
    expect(errors.monthlyPriceArs).toBe(ARS_PRICE_MESSAGES.format);
    expect(errors.monthlyPriceArs).toMatch(/número entero de pesos/);
  });

  it("rechaza los puntos y comas de miles, que un type=number leería como decimales", () => {
    for (const text of ["50.000", "1.000.000", "10,000", "$ 50.000"]) {
      const errors = errorsOf(createPlanSchema, makeValues({ yearlyPriceArs: text }));
      expect(errors.yearlyPriceArs, text).toBe(ARS_PRICE_MESSAGES.format);
    }
    expect(ARS_PRICE_MESSAGES.format).toMatch(/sin puntos, comas ni símbolos/);
  });

  it("rechaza 0 con el mensaje del mínimo y los negativos con el del formato", () => {
    expect(errorsOf(createPlanSchema, makeValues({ yearlyPriceArs: "0" })).yearlyPriceArs).toBe(
      ARS_PRICE_MESSAGES.min
    );
    for (const text of ["-1", "-29900"]) {
      expect(errorsOf(createPlanSchema, makeValues({ yearlyPriceArs: text })).yearlyPriceArs).toBe(
        ARS_PRICE_MESSAGES.format
      );
    }
    expect(ARS_PRICE_MESSAGES.min).toMatch(/\$ 1 o más/);
  });

  it("el tope es el del backend: 99.999.999 pesos", () => {
    expect(MAX_ARS_PRICE).toBe(99_999_999);
    const errors = errorsOf(createPlanSchema, makeValues({ monthlyPriceArs: String(MAX_ARS_PRICE + 1) }));
    expect(errors.monthlyPriceArs).toBe(ARS_PRICE_MESSAGES.max);
    expect(ARS_PRICE_MESSAGES.max).toContain("$ 99.999.999");
  });

  it("rechaza lo que no es texto, en español", () => {
    expect(errorsOf(createPlanSchema, { ...makeValues(), monthlyPriceArs: 29900 }).monthlyPriceArs).toBe(
      ARS_PRICE_MESSAGES.format
    );
    expect(errorsOf(createPlanSchema, { ...makeValues(), yearlyPriceArs: undefined }).yearlyPriceArs).toBe(
      ARS_PRICE_MESSAGES.format
    );
    expect(errorsOf(createPlanSchema, { ...makeValues(), yearlyPriceArs: null }).yearlyPriceArs).toBe(
      ARS_PRICE_MESSAGES.format
    );
  });

  it("valida cada ciclo por separado", () => {
    const errors = errorsOf(
      createPlanSchema,
      makeValues({ monthlyPriceArs: "29900", yearlyPriceArs: "0" })
    );
    expect(errors).toHaveProperty("yearlyPriceArs");
    expect(errors).not.toHaveProperty("monthlyPriceArs");
  });
});

describe("precios en USD del esquema", () => {
  it("acepta de 0 hasta lo que entra en la base de datos", () => {
    for (const price of [0, 9.99, MAX_USD_PRICE]) {
      expect(
        createPlanSchema.safeParse(makeValues({ monthlyPriceUsd: price, yearlyPriceUsd: price })).success
      ).toBe(true);
    }
  });

  it("rechaza más de lo que entra en la base de datos (numeric(10,2))", () => {
    const errors = errorsOf(createPlanSchema, makeValues({ yearlyPriceUsd: 100_000_000 }));
    expect(errors.yearlyPriceUsd).toBe(USD_PRICE_MESSAGES.max);
    expect(USD_PRICE_MESSAGES.max).toContain("99999999.99");
  });

  it("un precio vacío (null) o que no es número se rechaza en español, no se toma por 0", () => {
    for (const value of [null, undefined, Number.NaN, "9.99"]) {
      const errors = errorsOf(createPlanSchema, { ...makeValues(), monthlyPriceUsd: value });
      expect(errors.monthlyPriceUsd, String(value)).toBe(USD_PRICE_MESSAGES.required);
    }
  });
});

describe("límites del esquema", () => {
  it("acepta 0, un número y el máximo que entra en la base de datos", () => {
    for (const limit of [0, 12, MAX_PLAN_LIMIT]) {
      expect(createPlanSchema.safeParse(makeValues({ maxMenuItems: limit })).success).toBe(true);
    }
  });

  it("rechaza un límite vacío (null) con un mensaje que sugiere el tilde Ilimitado", () => {
    expect(errorsOf(createPlanSchema, makeValues({ maxTables: null })).maxTables).toBe(
      LIMIT_MESSAGES.required
    );
    expect(LIMIT_MESSAGES.required).toMatch(/Ilimitado/);
  });

  it("rechaza los decimales, los negativos y lo que no entra en un int", () => {
    expect(errorsOf(createPlanSchema, makeValues({ maxEmployees: 2.5 })).maxEmployees).toBe(
      LIMIT_MESSAGES.integer
    );
    expect(errorsOf(createPlanSchema, makeValues({ maxEmployees: -1 })).maxEmployees).toBe(
      LIMIT_MESSAGES.min
    );
    expect(errorsOf(createPlanSchema, makeValues({ maxCategories: MAX_PLAN_LIMIT + 1 })).maxCategories).toBe(
      LIMIT_MESSAGES.max
    );
    expect(LIMIT_MESSAGES.max).toContain("2.147.483.647");
  });

  it("rechaza lo que no es número, en español", () => {
    for (const value of [undefined, Number.NaN, "5"]) {
      const errors = errorsOf(createPlanSchema, { ...makeValues(), maxPromotions: value });
      expect(errors.maxPromotions, String(value)).toBe(LIMIT_MESSAGES.required);
    }
  });

  it("con el tilde Ilimitado no se valida el número (no se ve ni se manda)", () => {
    const values = makeValues({
      maxMenuItems: null,
      unlimitedMenuItems: true,
      maxTables: -7,
      unlimitedTables: true,
      maxEmployees: 2.5,
      unlimitedEmployees: true,
    });
    expect(createPlanSchema.safeParse(values).success).toBe(true);
    expect(editPlanSchema.safeParse(values).success).toBe(true);
  });

  it("el error de un límite cae en el campo de ese límite", () => {
    const errors = errorsOf(
      createPlanSchema,
      makeValues({ maxOptionGroups: null, maxMenuItems: 4, unlimitedPromotions: true, maxPromotions: null })
    );
    expect(Object.keys(errors)).toEqual(["maxOptionGroups"]);
  });

  it("también se valida en la edición", () => {
    expect(errorsOf(getPlanFormSchema("edit"), makeValues({ maxTables: null })).maxTables).toBe(
      LIMIT_MESSAGES.required
    );
  });
});

// `maxMenus` (the most menus, "cartas", of a restaurant) is a limit like the others: a whole number from 0,
// and -1 (unlimited) is the "Ilimitado" tick, never a typed number.
describe("límite de cartas (maxMenus)", () => {
  it.each([0, 1, 50, MAX_PLAN_LIMIT])("acepta %s, en el alta y en la edición", (maxMenus) => {
    expect(createPlanSchema.safeParse(makeValues({ maxMenus })).success).toBe(true);
    expect(editPlanSchema.safeParse(makeValues({ maxMenus })).success).toBe(true);
  });

  it("acepta -1 (ilimitado) con el tilde Ilimitado, sin validar el número", () => {
    const values = makeValues({ maxMenus: null, unlimitedMenus: true });

    expect(createPlanSchema.safeParse(values).success).toBe(true);
    expect(editPlanSchema.safeParse(values).success).toBe(true);
    expect(buildCreatePlanPayload(values).maxMenus).toBe(-1);
  });

  it.each([
    [1.5, LIMIT_MESSAGES.integer],
    [-2, LIMIT_MESSAGES.min],
    [-1, LIMIT_MESSAGES.min],
    [MAX_PLAN_LIMIT + 1, LIMIT_MESSAGES.max],
    [null, LIMIT_MESSAGES.required],
  ])("rechaza %s con el mensaje del límite, en el campo de las cartas", (maxMenus, message) => {
    expect(errorsOf(createPlanSchema, makeValues({ maxMenus }))).toEqual({ maxMenus: message });
    expect(errorsOf(editPlanSchema, makeValues({ maxMenus }))).toEqual({ maxMenus: message });
  });

  it("rechaza lo que no es número, en español", () => {
    for (const value of [undefined, Number.NaN, "3"]) {
      expect(errorsOf(createPlanSchema, { ...makeValues(), maxMenus: value }).maxMenus, String(value)).toBe(
        LIMIT_MESSAGES.required
      );
    }
  });

  it("el alta lo arranca vacío (0, sin tilde) y la edición toma el del plan", () => {
    expect(getPlanFormDefaults()).toMatchObject({ maxMenus: 0, unlimitedMenus: false });
    expect(getPlanFormDefaults(makePlan({ maxMenus: 5 }))).toMatchObject({ maxMenus: 5, unlimitedMenus: false });
    expect(getPlanFormDefaults(makePlan({ maxMenus: 0 }))).toMatchObject({ maxMenus: 0, unlimitedMenus: false });
  });

  it("un -1 del plan abre el tilde Ilimitado, con el número en 0", () => {
    expect(getPlanFormDefaults(makePlan({ maxMenus: -1 }))).toMatchObject({ maxMenus: 0, unlimitedMenus: true });
  });

  it("el alta y la edición mandan el número, el 0 y -1 como los demás límites", () => {
    for (const build of [buildCreatePlanPayload, buildUpdatePlanPayload]) {
      expect(build(makeValues({ maxMenus: 4 })).maxMenus).toBe(4);
      expect(build(makeValues({ maxMenus: 0 })).maxMenus).toBe(0);
      expect(build(makeValues({ maxMenus: 9, unlimitedMenus: true })).maxMenus).toBe(-1);
      expect(Object.keys(build(makeValues())).filter((key) => key.startsWith("unlimited"))).toEqual([]);
    }
  });
});

describe("descripción y nombre del esquema", () => {
  it("acepta una descripción de exactamente 255 caracteres", () => {
    const description = "a".repeat(PLAN_DESCRIPTION_MAX_LENGTH);
    expect(PLAN_DESCRIPTION_MAX_LENGTH).toBe(255);
    expect(createPlanSchema.safeParse(makeValues({ description })).success).toBe(true);
  });

  it("rechaza 256 caracteres con un mensaje que dice el límite", () => {
    const errors = errorsOf(
      createPlanSchema,
      makeValues({ description: "a".repeat(PLAN_DESCRIPTION_MAX_LENGTH + 1) })
    );
    expect(errors.description).toBe("La descripción no puede superar los 255 caracteres");
  });

  it("sigue exigiendo descripción y nombre", () => {
    const errors = errorsOf(createPlanSchema, makeValues({ description: "", displayName: "" }));
    expect(errors.description).toBe("La descripción es requerida");
    expect(errors.displayName).toBe("El nombre es requerido");
  });

  it("limita el nombre a 100 caracteres, como el backend", () => {
    expect(
      createPlanSchema.safeParse(
        makeValues({ displayName: "n".repeat(PLAN_DISPLAY_NAME_MAX_LENGTH) })
      ).success
    ).toBe(true);
    expect(
      errorsOf(createPlanSchema, makeValues({ displayName: "n".repeat(PLAN_DISPLAY_NAME_MAX_LENGTH + 1) }))
        .displayName
    ).toBe("El nombre no puede superar los 100 caracteres");
  });

  it("mantiene la validación de los precios en USD", () => {
    const errors = errorsOf(createPlanSchema, makeValues({ monthlyPriceUsd: -1 }));
    expect(errors.monthlyPriceUsd).toBe("El precio debe ser mayor o igual a 0");
    expect(USD_PRICE_MESSAGES.min).toBe("El precio debe ser mayor o igual a 0");
  });
});

describe("tipo de plan: obligatorio al crear, ignorado al editar", () => {
  it("al crear exige el tipo", () => {
    const errors = errorsOf(getPlanFormSchema("create"), makeValues({ planType: "" }));
    expect(errors.planType).toBe("El tipo de plan es requerido");
  });

  it("al editar no lo exige", () => {
    expect(getPlanFormSchema("edit")).toBe(editPlanSchema);
    expect(editPlanSchema.safeParse(makeValues({ planType: "" })).success).toBe(true);
  });
});

describe("getPlanFormDefaults", () => {
  it("en el alta arranca vacío y activo (como crea el backend)", () => {
    const defaults = getPlanFormDefaults();

    expect(defaults).toMatchObject({
      planType: "",
      displayName: "",
      description: "",
      monthlyPriceArs: "",
      yearlyPriceArs: "",
      monthlyPriceUsd: 0,
      yearlyPriceUsd: 0,
      deliveryEnabled: false,
      active: true,
    });
    expect(defaults.unlimitedMenuItems).toBe(false);
    expect(defaults.maxMenuItems).toBe(0);
  });

  it("en el alta la página de precios arranca a la venta, sin recomendar, con todas las funciones del catálogo, sin soporte y sin extras", () => {
    expect(getPlanFormDefaults(undefined, ["QR", "KITCHEN", "REPORTES_DE_VENTAS"])).toMatchObject({
      recommended: false,
      sellable: true,
      pricingFeatures: ["QR", "KITCHEN", "REPORTES_DE_VENTAS"],
      supportOnboarding: "NONE",
      supportWhatsapp: false,
      deliveryAddonPriceArs: "",
      invoicingAddonPriceArs: "",
    });
  });

  it("en el alta, sin el catálogo (todavía no llegó) no hay ninguna función tildada", () => {
    expect(getPlanFormDefaults().pricingFeatures).toEqual([]);
  });

  it("en el alta las funciones del formulario son una copia del catálogo", () => {
    const codes = ["QR", "KITCHEN"];
    getPlanFormDefaults(undefined, codes).pricingFeatures.push("SPLIT");

    expect(codes).toEqual(["QR", "KITCHEN"]);
  });

  it("en la edición descarta los códigos que el catálogo ya no tiene, en el orden del catálogo", () => {
    const plan = makePlan({ pricingFeatures: ["SPLIT", "BORRADA", "QR"] });

    expect(getPlanFormDefaults(plan, ["QR", "KITCHEN", "SPLIT"]).pricingFeatures).toEqual(["QR", "SPLIT"]);
  });

  it("en la edición, sin el catálogo, conserva los códigos que trae el plan", () => {
    const plan = makePlan({ pricingFeatures: ["SPLIT", "BORRADA", "QR"] });

    expect(getPlanFormDefaults(plan).pricingFeatures).toEqual(["SPLIT", "BORRADA", "QR"]);
  });

  it("un plan sin la lista de funciones se abre sin ninguna", () => {
    const plan = makePlan();
    delete (plan as Partial<typeof plan>).pricingFeatures;

    expect(getPlanFormDefaults(plan).pricingFeatures).toEqual([]);
    expect(getPlanFormDefaults(plan, ["QR"]).pricingFeatures).toEqual([]);
  });

  it("en la edición la página de precios sale del plan", () => {
    const defaults = getPlanFormDefaults(
      makePlan({
        recommended: true,
        sellable: false,
        pricingFeatures: ["QR", "SPLIT"],
        supportOnboarding: "SESSION_FOLLOW_UP",
        supportWhatsapp: true,
        deliveryAddonPriceArs: 12000,
        invoicingAddonPriceArs: 15000,
      })
    );

    expect(defaults).toMatchObject({
      recommended: true,
      sellable: false,
      pricingFeatures: ["QR", "SPLIT"],
      supportOnboarding: "SESSION_FOLLOW_UP",
      supportWhatsapp: true,
      deliveryAddonPriceArs: "12000",
      invoicingAddonPriceArs: "15000",
    });
  });

  it("un plan sin soporte (null) se ve como 'Sin soporte' y sin extras quedan los campos vacíos", () => {
    const defaults = getPlanFormDefaults(
      makePlan({ supportOnboarding: null, deliveryAddonPriceArs: null, invoicingAddonPriceArs: null })
    );

    expect(defaults.supportOnboarding).toBe("NONE");
    expect(defaults.deliveryAddonPriceArs).toBe("");
    expect(defaults.invoicingAddonPriceArs).toBe("");
  });

  it("un plan de un backend que todavía no trae el precio de la facturación se abre con ese campo vacío", () => {
    const plan = makePlan({ deliveryAddonPriceArs: 12000 });
    delete (plan as Partial<typeof plan>).invoicingAddonPriceArs;

    const defaults = getPlanFormDefaults(plan);

    expect(defaults.deliveryAddonPriceArs).toBe("12000");
    expect(defaults.invoicingAddonPriceArs).toBe("");
  });

  it("la lista de funciones del formulario es una copia: tildar una no toca el plan", () => {
    const plan = makePlan({ pricingFeatures: ["QR"] });
    const defaults = getPlanFormDefaults(plan);

    defaults.pricingFeatures.push("SPLIT");

    expect(plan.pricingFeatures).toEqual(["QR"]);
  });

  it("en la edición toma todo del plan, incluidos los precios ARS", () => {
    const defaults = getPlanFormDefaults(makePlan());

    expect(defaults).toMatchObject({
      planType: "PRO",
      displayName: "Pro",
      description: "Plan profesional",
      maxMenuItems: 500,
      monthlyPriceUsd: 9.99,
      yearlyPriceUsd: 99.9,
      monthlyPriceArs: "29900",
      yearlyPriceArs: "299000",
      deliveryEnabled: true,
      active: true,
    });
  });

  it("un plan sin precio ARS queda con el campo vacío en el formulario", () => {
    const defaults = getPlanFormDefaults(makePlan({ monthlyPriceArs: null, yearlyPriceArs: null }));
    expect(defaults.monthlyPriceArs).toBe("");
    expect(defaults.yearlyPriceArs).toBe("");
  });

  it("-1 en un límite se muestra como ilimitado con el número en 0", () => {
    const defaults = getPlanFormDefaults(makePlan({ maxTables: -1, maxPromotions: -1 }));

    expect(defaults.unlimitedTables).toBe(true);
    expect(defaults.maxTables).toBe(0);
    expect(defaults.unlimitedPromotions).toBe(true);
    expect(defaults.maxPromotions).toBe(0);
    expect(defaults.unlimitedMenuItems).toBe(false);
    expect(defaults.maxMenuItems).toBe(500);
  });

  it("`active` viene del plan: un plan inactivo no se reactiva solo", () => {
    expect(getPlanFormDefaults(makePlan({ active: false })).active).toBe(false);
    expect(getPlanFormDefaults(makePlan({ active: true })).active).toBe(true);
  });

  it("un plan sin dato de `active` no se convierte en activo ni en inactivo", () => {
    expect(getPlanFormDefaults(makePlan({ active: undefined })).active).toBeUndefined();
  });
});

describe("the LIGHT plan type", () => {
  it("PLAN_TYPES lists every type lowest tier first, with LIGHT between BASIC and PRO", () => {
    expect([...PLAN_TYPES]).toEqual(["FREE", "BASIC", "LIGHT", "PRO", "ENTERPRISE"]);
  });

  it("is a valid type to create and to edit: no rule limits the plan types", () => {
    const values = makeValues({ planType: "LIGHT", displayName: "Light", description: "Entry plan" });

    expect(createPlanSchema.safeParse(values).success).toBe(true);
    expect(editPlanSchema.safeParse(values).success).toBe(true);
  });

  it("lets the super admin review the seeded placeholders and activate it from the edit form", () => {
    // The seeded LIGHT row is inactive, with placeholder limits and prices.
    const seeded = makePlan({ planType: "LIGHT", displayName: "Light", active: false, maxTables: 5, monthlyPriceArs: null, yearlyPriceArs: null });
    const defaults = getPlanFormDefaults(seeded);
    expect(defaults).toMatchObject({ planType: "LIGHT", active: false, maxTables: 5, monthlyPriceArs: "", yearlyPriceArs: "" });

    const reviewed = { ...defaults, maxTables: 12, monthlyPriceArs: "9900", yearlyPriceArs: "99000", active: true };
    expect(editPlanSchema.safeParse(reviewed).success).toBe(true);

    const payload = buildUpdatePlanPayload(reviewed);
    expect(payload).toMatchObject({ maxTables: 12, monthlyPriceArs: 9900, yearlyPriceArs: 99000, active: true });
    expect(payload).not.toHaveProperty("planType");
  });

  it("buildCreatePlanPayload sends LIGHT as the plan type", () => {
    expect(buildCreatePlanPayload(makeValues({ planType: "LIGHT" })).planType).toBe("LIGHT");
  });
});

describe("buildCreatePlanPayload", () => {
  it("incluye planType y los precios ARS", () => {
    const payload = buildCreatePlanPayload(
      makeValues({ planType: "BASIC", monthlyPriceArs: "15900", yearlyPriceArs: "" })
    );

    expect(payload.planType).toBe("BASIC");
    expect(payload.monthlyPriceArs).toBe(15900);
    expect(payload.yearlyPriceArs).toBeNull();
    expect(payload.active).toBe(true);
  });

  it("no manda los tildes de ilimitado: los traduce a -1", () => {
    const payload = buildCreatePlanPayload(
      makeValues({
        maxMenuItems: 10,
        unlimitedMenuItems: true,
        maxTables: 20,
        unlimitedTables: true,
        maxEmployees: 30,
        unlimitedEmployees: true,
        maxCategories: 40,
        unlimitedCategories: true,
        maxMenus: 45,
        unlimitedMenus: true,
        maxOptionGroups: 50,
        unlimitedOptionGroups: true,
        maxPromotions: 60,
        unlimitedPromotions: true,
      })
    );

    expect(payload).toMatchObject({
      maxMenuItems: -1,
      maxTables: -1,
      maxEmployees: -1,
      maxCategories: -1,
      maxMenus: -1,
      maxOptionGroups: -1,
      maxPromotions: -1,
    });
    expect(Object.keys(payload).filter((key) => key.startsWith("unlimited"))).toEqual([]);
  });

  it("un límite que no es ilimitado conserva su valor, también el 0", () => {
    const payload = buildCreatePlanPayload(
      makeValues({ maxMenuItems: 0, maxTables: 12, unlimitedTables: false })
    );

    expect(payload.maxMenuItems).toBe(0);
    expect(payload.maxTables).toBe(12);
  });

  it("un precio ARS vacío (o de puros espacios) viaja como null", () => {
    const payload = buildCreatePlanPayload(makeValues({ monthlyPriceArs: "", yearlyPriceArs: "  " }));

    expect(payload.monthlyPriceArs).toBeNull();
    expect(payload.yearlyPriceArs).toBeNull();
  });

  it("un precio ARS escrito viaja como número entero", () => {
    const payload = buildCreatePlanPayload(makeValues({ monthlyPriceArs: "29900", yearlyPriceArs: "299000" }));

    expect(payload.monthlyPriceArs).toBe(29900);
    expect(payload.yearlyPriceArs).toBe(299000);
  });
});

describe("buildUpdatePlanPayload", () => {
  it("nunca incluye planType, aunque el formulario lo tenga para mostrarlo", () => {
    const payload = buildUpdatePlanPayload(makeValues({ planType: "PRO" }));

    expect(payload).not.toHaveProperty("planType");
    expect(Object.keys(payload)).not.toContain("planType");
  });

  it("incluye los campos del plan y los precios ARS", () => {
    const payload = buildUpdatePlanPayload(
      makeValues({ monthlyPriceArs: "49900", yearlyPriceArs: "499000", monthlyPriceUsd: 9.9 })
    );

    expect(payload).toMatchObject({
      displayName: "Pro",
      description: "Plan profesional",
      monthlyPriceUsd: 9.9,
      monthlyPriceArs: 49900,
      yearlyPriceArs: 499000,
      deliveryEnabled: false,
    });
  });

  it("un precio ARS vacío viaja como null para que el backend lo borre", () => {
    const payload = buildUpdatePlanPayload(makeValues({ monthlyPriceArs: "" }));

    expect(payload).toHaveProperty("monthlyPriceArs", null);
  });

  it("traduce ilimitado a -1 igual que el alta", () => {
    const payload = buildUpdatePlanPayload(
      makeValues({ maxEmployees: 7, unlimitedEmployees: true, maxCategories: 8 })
    );

    expect(payload.maxEmployees).toBe(-1);
    expect(payload.maxCategories).toBe(8);
    expect(Object.keys(payload).filter((key) => key.startsWith("unlimited"))).toEqual([]);
  });

  it("manda `active` tal como lo dejó el formulario, también false", () => {
    expect(buildUpdatePlanPayload(makeValues({ active: false }))).toHaveProperty("active", false);
    expect(buildUpdatePlanPayload(makeValues({ active: true }))).toHaveProperty("active", true);
  });

  it("no manda `active` si el plan no tenía el dato y nadie lo tocó", () => {
    const payload = buildUpdatePlanPayload(makeValues({ active: undefined }));

    expect(payload).not.toHaveProperty("active");
  });

  it("guardar un plan inactivo sin tocar el interruptor lo deja inactivo", () => {
    const values = getPlanFormDefaults(makePlan({ active: false }));

    expect(buildUpdatePlanPayload(values)).toHaveProperty("active", false);
  });
});

/** Cada límite con el tilde que lo deja sin tope. Un número distinto por límite: un cruce se nota. */
const LIMITS = [
  ["maxMenuItems", "unlimitedMenuItems"],
  ["maxTables", "unlimitedTables"],
  ["maxEmployees", "unlimitedEmployees"],
  ["maxCategories", "unlimitedCategories"],
  ["maxMenus", "unlimitedMenus"],
  ["maxOptionGroups", "unlimitedOptionGroups"],
  ["maxPromotions", "unlimitedPromotions"],
] as const;

const DISTINCT_LIMITS = {
  maxMenuItems: 11,
  maxTables: 22,
  maxEmployees: 33,
  maxCategories: 44,
  maxMenus: 77,
  maxOptionGroups: 55,
  maxPromotions: 66,
};

describe.each(LIMITS)("límite %s / %s", (max, unlimited) => {
  it("un -1 del plan abre solo su propio tilde y deja en 0 solo su propio número", () => {
    const defaults: Record<string, unknown> = getPlanFormDefaults(
      makePlan({ ...DISTINCT_LIMITS, [max]: -1 })
    );

    for (const [otherMax, otherUnlimited] of LIMITS) {
      expect(defaults[otherUnlimited], otherUnlimited).toBe(otherUnlimited === unlimited);
      expect(defaults[otherMax], otherMax).toBe(otherMax === max ? 0 : DISTINCT_LIMITS[otherMax]);
    }
  });

  it("su tilde manda -1 solo en su propio campo, en el alta y en la edición", () => {
    const values = makeValues({ ...DISTINCT_LIMITS, [unlimited]: true });

    for (const build of [buildCreatePlanPayload, buildUpdatePlanPayload]) {
      const payload = build(values) as unknown as Record<string, unknown>;
      for (const [otherMax] of LIMITS) {
        expect(payload[otherMax], otherMax).toBe(otherMax === max ? -1 : DISTINCT_LIMITS[otherMax]);
      }
    }
  });
});

describe("módulos incluidos del plan", () => {
  const ALL = ["ORDERS", "KITCHEN", "SALON", "TABLES"];

  describe("getPlanFormDefaults", () => {
    it("un plan nuevo arranca con los cuatro módulos incluidos (como lo crea el backend)", () => {
      expect(getPlanFormDefaults().includedModules).toEqual(ALL);
    });

    it("cada alta recibe su propia lista: tocarla no cambia el valor de las demás", () => {
      const first = getPlanFormDefaults().includedModules;
      first.pop();

      expect(getPlanFormDefaults().includedModules).toEqual(ALL);
      expect([...PLAN_MODULES]).toEqual(ALL);
    });

    it("en la edición toma los módulos del plan", () => {
      expect(getPlanFormDefaults(makePlan({ includedModules: ["SALON"] })).includedModules).toEqual(["SALON"]);
    });

    it("un plan sin módulos queda con la lista vacía, no con la lista por defecto", () => {
      expect(getPlanFormDefaults(makePlan({ includedModules: [] })).includedModules).toEqual([]);
    });

    it("un plan que no trae la lista (un backend anterior) se muestra con todos los módulos", () => {
      expect(getPlanFormDefaults(makePlan({ includedModules: undefined })).includedModules).toEqual(ALL);
      const plan = makePlan();
      delete (plan as Partial<Plan>).includedModules;
      expect(getPlanFormDefaults(plan).includedModules).toEqual(ALL);
    });

    it("un `null` se lee como una lista que falta", () => {
      const plan = makePlan({ includedModules: null as unknown as Plan["includedModules"] });
      expect(getPlanFormDefaults(plan).includedModules).toEqual(ALL);
    });

    it("el formulario solo guarda los módulos que sabe mostrar, en orden y sin repetidos", () => {
      const plan = makePlan({
        includedModules: ["TABLES", "KITCHEN", "ORDERS", "TABLES", "FUTURE"] as unknown as Plan["includedModules"],
      });
      expect(getPlanFormDefaults(plan).includedModules).toEqual(["ORDERS", "KITCHEN", "TABLES"]);
    });

    it("no comparte la lista con el plan: editar el formulario no cambia el plan", () => {
      const plan = makePlan({ includedModules: ["KITCHEN"] });
      getPlanFormDefaults(plan).includedModules.push("SALON");

      expect(plan.includedModules).toEqual(["KITCHEN"]);
    });
  });

  describe("esquema", () => {
    it.each([
      ["los cuatro", ALL],
      ["solo Pedidos y caja", ["ORDERS"]],
      ["Pedidos y caja con cocina", ["ORDERS", "KITCHEN"]],
      ["Pedidos y caja con salón y mesas", ["ORDERS", "SALON", "TABLES"]],
      ["ninguno (solo carta online)", []],
    ])("acepta %s, en el alta y en la edición", (_name, includedModules) => {
      const values = makeValues({ includedModules: includedModules as PlanFormValues["includedModules"] });

      expect(createPlanSchema.safeParse(values).success).toBe(true);
      expect(editPlanSchema.safeParse(values).success).toBe(true);
    });

    // Same rule as the backend's `ordersRequiredForModules`: the form must not send what the API refuses.
    it.each([
      ["cocina", ["KITCHEN"]],
      ["salón", ["SALON"]],
      ["mesas", ["TABLES"]],
      ["cocina, salón y mesas", ["KITCHEN", "SALON", "TABLES"]],
    ])("rechaza %s sin Pedidos y caja, con su mensaje en el campo de los módulos", (_name, includedModules) => {
      const values = makeValues({ includedModules: includedModules as PlanFormValues["includedModules"] });

      expect(errorsOf(createPlanSchema, values)).toEqual({ includedModules: MODULES_MESSAGES.ordersRequired });
      expect(errorsOf(editPlanSchema, values)).toEqual({ includedModules: MODULES_MESSAGES.ordersRequired });
    });

    it("el mensaje dice qué módulos lo necesitan y cómo salir", () => {
      expect(MODULES_MESSAGES.ordersRequired).toMatch(/Comandas y cocina, Salón y Mesas y mozos necesitan Pedidos y caja/);
      expect(MODULES_MESSAGES.ordersRequired).toMatch(/Incluir Pedidos y caja o quitar esos módulos/);
    });

    it("el error de los módulos no tapa el de otro campo ni al revés", () => {
      const errors = errorsOf(createPlanSchema, makeValues({ includedModules: ["SALON"], maxTables: null }));

      expect(Object.keys(errors).sort()).toEqual(["includedModules", "maxTables"]);
    });

    it("rechaza un módulo desconocido", () => {
      const values = { ...makeValues(), includedModules: ["KITCHEN", "DELIVERY"] };

      expect(errorsOf(createPlanSchema, values)).toHaveProperty(["includedModules.1"]);
    });

    it("rechaza lo que no es una lista", () => {
      expect(createPlanSchema.safeParse({ ...makeValues(), includedModules: "KITCHEN" }).success).toBe(false);
    });
  });

  describe("buildCreatePlanPayload", () => {
    it("manda los cuatro módulos si no se tocó nada", () => {
      expect(buildCreatePlanPayload(makeValues()).includedModules).toEqual(ALL);
    });

    it("manda exactamente los elegidos", () => {
      expect(
        buildCreatePlanPayload(makeValues({ includedModules: ["ORDERS", "KITCHEN", "TABLES"] })).includedModules
      ).toEqual(["ORDERS", "KITCHEN", "TABLES"]);
    });

    it("manda la lista vacía (un plan sin módulos): no la confunde con no mandar nada", () => {
      const payload = buildCreatePlanPayload(makeValues({ includedModules: [] }));

      expect(payload).toHaveProperty("includedModules");
      expect(payload.includedModules).toEqual([]);
    });

    it("los manda en orden y sin repetidos", () => {
      const values = makeValues({ includedModules: ["TABLES", "KITCHEN", "ORDERS", "TABLES"] });

      expect(buildCreatePlanPayload(values).includedModules).toEqual(["ORDERS", "KITCHEN", "TABLES"]);
    });
  });

  describe("buildUpdatePlanPayload", () => {
    // `includedModules` replaces the whole list in the backend: it only goes out if the group was touched.
    it("no manda los módulos si no se tocó el grupo, aunque el formulario tenga una lista", () => {
      const values = getPlanFormDefaults(makePlan({ includedModules: ["SALON", "TABLES"] }));

      for (const payload of [buildUpdatePlanPayload(values), buildUpdatePlanPayload(values, { modulesTouched: false })]) {
        expect(payload).not.toHaveProperty("includedModules");
        expect(Object.keys(payload)).not.toContain("includedModules");
      }
    });

    it("tocado: manda la lista completa", () => {
      const values = makeValues({ includedModules: ["SALON", "TABLES"] });

      expect(buildUpdatePlanPayload(values, { modulesTouched: true }).includedModules).toEqual(["SALON", "TABLES"]);
    });

    it("tocado y vaciado: manda la lista vacía (reemplaza la lista entera por ninguno), no la omite", () => {
      const payload = buildUpdatePlanPayload(makeValues({ includedModules: [] }), { modulesTouched: true });

      expect(payload).toHaveProperty("includedModules");
      expect(payload.includedModules).toEqual([]);
    });

    it("tocado: los manda en orden y sin repetidos", () => {
      const values = makeValues({ includedModules: ["TABLES", "KITCHEN", "ORDERS", "TABLES"] });

      expect(buildUpdatePlanPayload(values, { modulesTouched: true }).includedModules).toEqual([
        "ORDERS",
        "KITCHEN",
        "TABLES",
      ]);
    });

    it("tocado: no comparte la lista con el formulario", () => {
      const values = makeValues({ includedModules: ["SALON"] });

      expect(buildUpdatePlanPayload(values, { modulesTouched: true }).includedModules).not.toBe(
        values.includedModules
      );
    });

    it("el resto del cuerpo no cambia por los módulos: nunca lleva planType", () => {
      for (const modulesTouched of [false, true]) {
        const payload = buildUpdatePlanPayload(makeValues({ includedModules: ["SALON"] }), { modulesTouched });

        expect(payload).not.toHaveProperty("planType");
        expect(payload).toMatchObject({ displayName: "Pro", deliveryEnabled: false });
      }
    });
  });

  describe("haveModulesChanged", () => {
    const plan = makePlan({ includedModules: ["KITCHEN", "SALON"] });
    const withModules = (includedModules: PlanFormValues["includedModules"], from: Plan = plan) => ({
      ...getPlanFormDefaults(from),
      includedModules,
    });

    it("el formulario recién abierto no tiene cambios", () => {
      expect(haveModulesChanged(getPlanFormDefaults(plan), plan)).toBe(false);
    });

    it("agregar, sacar o vaciar los módulos es un cambio", () => {
      expect(haveModulesChanged(withModules(["KITCHEN", "SALON", "TABLES"]), plan)).toBe(true);
      expect(haveModulesChanged(withModules(["KITCHEN"]), plan)).toBe(true);
      expect(haveModulesChanged(withModules([]), plan)).toBe(true);
      expect(haveModulesChanged(withModules(["KITCHEN", "TABLES"]), plan)).toBe(true);
    });

    it("tocar un interruptor y volver a dejarlo como estaba no es un cambio", () => {
      expect(haveModulesChanged(withModules(["KITCHEN", "SALON"]), plan)).toBe(false);
    });

    it("no importa en qué orden se encendieron", () => {
      expect(haveModulesChanged(withModules(["SALON", "KITCHEN"]), plan)).toBe(false);
    });

    it("un plan sin módulos: sigue igual hasta que se enciende uno", () => {
      const empty = makePlan({ includedModules: [] });

      expect(haveModulesChanged(withModules([], empty), empty)).toBe(false);
      expect(haveModulesChanged(withModules(["TABLES"], empty), empty)).toBe(true);
    });

    it("un plan que no trae la lista se muestra con todos: cambia solo si se saca alguno", () => {
      const legacy = makePlan({ includedModules: undefined });

      expect(haveModulesChanged(getPlanFormDefaults(legacy), legacy)).toBe(false);
      expect(haveModulesChanged(withModules(["KITCHEN", "TABLES"], legacy), legacy)).toBe(true);
    });
  });

  // A module added later by the backend is not one this form can show, and the list is replaced whole.
  describe("un plan con un módulo que esta pantalla no conoce", () => {
    const future = makePlan({
      includedModules: ["KITCHEN", "FUTURE"] as unknown as Plan["includedModules"],
    });

    it("guardar sin tocar el grupo (por ejemplo, solo un precio) no manda la lista", () => {
      const values = { ...getPlanFormDefaults(future), monthlyPriceArs: "49900" };

      expect(haveModulesChanged(values, future)).toBe(false);
      const payload = buildUpdatePlanPayload(values, { modulesTouched: haveModulesChanged(values, future) });
      expect(payload).toHaveProperty("monthlyPriceArs", 49900);
      expect(payload).not.toHaveProperty("includedModules");
    });

    it("si se toca el grupo, manda la lista completa de los módulos conocidos", () => {
      const values = { ...getPlanFormDefaults(future), includedModules: ["KITCHEN", "SALON"] as PlanFormValues["includedModules"] };

      expect(haveModulesChanged(values, future)).toBe(true);
      expect(buildUpdatePlanPayload(values, { modulesTouched: true }).includedModules).toEqual(["KITCHEN", "SALON"]);
    });
  });
});

describe("tipos de plan", () => {
  it("incluye BASIC y LIGHT, en ese orden, entre FREE y PRO", () => {
    expect(PLAN_TYPES).toEqual(["FREE", "BASIC", "LIGHT", "PRO", "ENTERPRISE"]);
  });
});

describe("solo pedidos manuales (manualOrdersOnly)", () => {
  it("un plan nuevo arranca sin la marca: carga pedidos de la carta y a mano, como siempre", () => {
    expect(getPlanFormDefaults().manualOrdersOnly).toBe(false);
  });

  it("en la edición toma la marca del plan", () => {
    expect(getPlanFormDefaults(makePlan({ manualOrdersOnly: true })).manualOrdersOnly).toBe(true);
    expect(getPlanFormDefaults(makePlan({ manualOrdersOnly: false })).manualOrdersOnly).toBe(false);
  });

  it("un plan de un backend que todavía no trae la marca se abre sin ella", () => {
    const { manualOrdersOnly: _omitted, ...withoutFlag } = makePlan();

    expect(getPlanFormDefaults(withoutFlag as Plan).manualOrdersOnly).toBe(false);
  });

  it("el esquema la acepta encendida y apagada, al crear y al editar, y exige que sea un booleano", () => {
    for (const schema of [createPlanSchema, editPlanSchema]) {
      expect(schema.safeParse(makeValues({ manualOrdersOnly: true })).success).toBe(true);
      expect(schema.safeParse(makeValues({ manualOrdersOnly: false })).success).toBe(true);
      expect(errorsOf(schema, { ...makeValues(), manualOrdersOnly: "yes" })).toHaveProperty("manualOrdersOnly");
    }
  });

  it("no es un error combinarla con cocina, salón o mesas: el formulario solo avisa", () => {
    const values = makeValues({ manualOrdersOnly: true, includedModules: ["ORDERS", "KITCHEN", "SALON", "TABLES"] });

    expect(createPlanSchema.safeParse(values).success).toBe(true);
    expect(editPlanSchema.safeParse(values).success).toBe(true);
  });

  it("el alta y la edición mandan la marca, también apagada", () => {
    expect(buildCreatePlanPayload(makeValues({ manualOrdersOnly: true }))).toHaveProperty("manualOrdersOnly", true);
    expect(buildCreatePlanPayload(makeValues())).toHaveProperty("manualOrdersOnly", false);
    expect(buildUpdatePlanPayload(makeValues({ manualOrdersOnly: true }))).toHaveProperty("manualOrdersOnly", true);
    expect(buildUpdatePlanPayload(makeValues({ manualOrdersOnly: false }))).toHaveProperty("manualOrdersOnly", false);
  });

  it("guardar un plan sin tocar nada devuelve la marca que traía", () => {
    const plan = makePlan({ manualOrdersOnly: true });

    expect(buildUpdatePlanPayload(getPlanFormDefaults(plan))).toHaveProperty("manualOrdersOnly", true);
  });

  it("el plan BASIC se arma con solo Pedidos y caja y la marca encendida, sin tocar el resto", () => {
    const basic = makePlan({ planType: "BASIC", displayName: "Basic", manualOrdersOnly: false });
    const values = { ...getPlanFormDefaults(basic), manualOrdersOnly: true, includedModules: ["ORDERS" as const] };

    expect(editPlanSchema.safeParse(values).success).toBe(true);
    expect(haveModulesChanged(values, basic)).toBe(true);
    expect(buildUpdatePlanPayload(values, { modulesTouched: true })).toMatchObject({
      includedModules: ["ORDERS"],
      manualOrdersOnly: true,
      deliveryEnabled: true,
    });
  });
});

describe("página de precios en el esquema", () => {
  it("acepta cualquier combinación de funciones, también ninguna", () => {
    for (const pricingFeatures of [[], ["QR"], ["SPLIT", "QR"]] as const) {
      expect(createPlanSchema.safeParse(makeValues({ pricingFeatures: [...pricingFeatures] })).success).toBe(true);
    }
  });

  it("no valida contra una lista fija: el catálogo es editable, cualquier código es un texto válido", () => {
    expect(
      createPlanSchema.safeParse(makeValues({ pricingFeatures: ["QR", "REPORTES_DE_VENTAS", "TELEPORT"] })).success
    ).toBe(true);
  });

  it("rechaza una función repetida y un código vacío", () => {
    expect(errorsOf(createPlanSchema, makeValues({ pricingFeatures: ["QR", "QR"] }))).toHaveProperty("pricingFeatures");
    expect(Object.keys(errorsOf(createPlanSchema, makeValues({ pricingFeatures: [""] }))).some((path) => path.startsWith("pricingFeatures"))).toBe(true);
  });

  it("rechaza un nivel de soporte que no existe", () => {
    expect(errorsOf(createPlanSchema, { ...makeValues(), supportOnboarding: "VIP" })).toHaveProperty("supportOnboarding");
    for (const supportOnboarding of ["NONE", "GUIDE", "SESSION", "SESSION_FOLLOW_UP"] as const) {
      expect(createPlanSchema.safeParse(makeValues({ supportOnboarding })).success).toBe(true);
    }
  });

  it("WhatsApp tildado sin soporte no es válido, ni al crear ni al editar", () => {
    const values = makeValues({ supportOnboarding: "NONE", supportWhatsapp: true });

    expect(errorsOf(createPlanSchema, values).supportWhatsapp).toBe(SUPPORT_MESSAGES.whatsappNeedsSupport);
    expect(errorsOf(editPlanSchema, values).supportWhatsapp).toBe(SUPPORT_MESSAGES.whatsappNeedsSupport);
  });

  it("WhatsApp con soporte es válido, y sin soporte y destildado también", () => {
    expect(createPlanSchema.safeParse(makeValues({ supportOnboarding: "GUIDE", supportWhatsapp: true })).success).toBe(true);
    expect(createPlanSchema.safeParse(makeValues({ supportOnboarding: "NONE", supportWhatsapp: false })).success).toBe(true);
  });

  it.each(["deliveryAddonPriceArs", "invoicingAddonPriceArs"] as const)(
    "el precio del extra %s sigue las reglas de los precios ARS",
    (field) => {
      expect(createPlanSchema.safeParse(makeValues({ [field]: "" })).success).toBe(true);
      expect(createPlanSchema.safeParse(makeValues({ [field]: "12000" })).success).toBe(true);
      expect(errorsOf(createPlanSchema, makeValues({ [field]: "12.000" }))[field]).toBe(ARS_PRICE_MESSAGES.format);
      expect(errorsOf(createPlanSchema, makeValues({ [field]: "0" }))[field]).toBe(ARS_PRICE_MESSAGES.min);
      expect(errorsOf(createPlanSchema, makeValues({ [field]: String(MAX_ARS_PRICE + 1) }))[field]).toBe(
        ARS_PRICE_MESSAGES.max
      );
    }
  );

  it("el error de un extra no se contagia al otro", () => {
    const errors = errorsOf(createPlanSchema, makeValues({ deliveryAddonPriceArs: "12.000", invoicingAddonPriceArs: "15000" }));

    expect(errors).toHaveProperty("deliveryAddonPriceArs");
    expect(errors).not.toHaveProperty("invoicingAddonPriceArs");
  });
});

describe("página de precios en los cuerpos que se mandan", () => {
  it("el alta manda recomendado, a la venta, funciones, soporte, WhatsApp y los dos extras", () => {
    const payload = buildCreatePlanPayload(
      makeValues({
        recommended: true,
        sellable: false,
        pricingFeatures: ["QR", "PAYMENTS"],
        supportOnboarding: "SESSION",
        supportWhatsapp: true,
        deliveryAddonPriceArs: "12000",
        invoicingAddonPriceArs: "15000",
      }),
      { catalogCodes: CATALOG }
    );

    expect(payload).toMatchObject({
      recommended: true,
      sellable: false,
      pricingFeatures: ["QR", "PAYMENTS"],
      supportOnboarding: "SESSION",
      supportWhatsapp: true,
      deliveryAddonPriceArs: 12000,
      invoicingAddonPriceArs: 15000,
    });
  });

  it("la edición manda los mismos campos", () => {
    const payload = buildUpdatePlanPayload(
      makeValues({
        recommended: true,
        supportOnboarding: "GUIDE",
        deliveryAddonPriceArs: "9000",
        invoicingAddonPriceArs: "11000",
      })
    );

    expect(payload).toMatchObject({
      recommended: true,
      sellable: true,
      supportOnboarding: "GUIDE",
      deliveryAddonPriceArs: 9000,
      invoicingAddonPriceArs: 11000,
    });
  });

  it("'Sin soporte' viaja como null (en un PUT es la orden de borrarlo) y vacío en los extras también", () => {
    for (const build of [buildCreatePlanPayload, buildUpdatePlanPayload]) {
      const payload = build(
        makeValues({ supportOnboarding: "NONE", deliveryAddonPriceArs: "", invoicingAddonPriceArs: "" })
      );

      expect(payload).toHaveProperty("supportOnboarding", null);
      expect(payload).toHaveProperty("deliveryAddonPriceArs", null);
      expect(payload).toHaveProperty("invoicingAddonPriceArs", null);
    }
  });

  it("nunca manda WhatsApp tildado sin soporte: viaja false", () => {
    for (const build of [buildCreatePlanPayload, buildUpdatePlanPayload]) {
      const payload = build(makeValues({ supportOnboarding: "NONE", supportWhatsapp: true }));

      expect(payload).toHaveProperty("supportWhatsapp", false);
    }
  });

  it("manda las funciones en el orden del catálogo, sea cual sea el orden en que se tildaron", () => {
    const payload = buildUpdatePlanPayload(makeValues({ pricingFeatures: ["SPLIT", "QR", "OPTIONS"] }), {
      catalogCodes: CATALOG,
    });

    expect(payload.pricingFeatures).toEqual(["QR", "OPTIONS", "SPLIT"]);
  });

  it("sigue el orden que el catálogo tenga hoy y acepta códigos nuevos", () => {
    const catalog = ["REPORTES_DE_VENTAS", "SPLIT", "QR"];

    expect(
      buildUpdatePlanPayload(makeValues({ pricingFeatures: ["QR", "REPORTES_DE_VENTAS"] }), { catalogCodes: catalog })
        .pricingFeatures
    ).toEqual(["REPORTES_DE_VENTAS", "QR"]);
    expect(
      buildCreatePlanPayload(makeValues({ pricingFeatures: ["QR", "REPORTES_DE_VENTAS"] }), { catalogCodes: catalog })
        .pricingFeatures
    ).toEqual(["REPORTES_DE_VENTAS", "QR"]);
  });

  it("descarta en silencio un código que el catálogo ya no tiene: nunca se manda uno desconocido", () => {
    for (const build of [buildCreatePlanPayload, buildUpdatePlanPayload]) {
      const payload = build(makeValues({ pricingFeatures: ["QR", "BORRADA"] }), { catalogCodes: CATALOG });

      expect(payload.pricingFeatures).toEqual(["QR"]);
    }
  });

  it("una lista vacía viaja vacía: en un PUT reemplaza la lista y es válida", () => {
    expect(buildUpdatePlanPayload(makeValues({ pricingFeatures: [] }), { catalogCodes: CATALOG })).toHaveProperty(
      "pricingFeatures",
      []
    );
  });

  it("sin el catálogo (no se pudo leer) la lista no viaja: el plan conserva la suya", () => {
    expect(buildUpdatePlanPayload(makeValues({ pricingFeatures: ["QR"] }))).not.toHaveProperty("pricingFeatures");
    expect(buildUpdatePlanPayload(makeValues({ pricingFeatures: ["QR"] }), { modulesTouched: true })).not.toHaveProperty(
      "pricingFeatures"
    );
    expect(buildCreatePlanPayload(makeValues({ pricingFeatures: ["QR"] }))).not.toHaveProperty("pricingFeatures");
  });

  it("con el catálogo y los módulos tocados viajan las dos listas", () => {
    const payload = buildUpdatePlanPayload(makeValues({ pricingFeatures: ["QR"] }), {
      modulesTouched: true,
      catalogCodes: CATALOG,
    });

    expect(payload).toMatchObject({ pricingFeatures: ["QR"], includedModules: expect.any(Array) });
  });

  it("guardar un plan sin tocar nada devuelve lo mismo que trae el plan", () => {
    const plan = makePlan({
      recommended: true,
      sellable: false,
      pricingFeatures: ["KITCHEN", "BRAND"],
      supportOnboarding: "SESSION_FOLLOW_UP",
      supportWhatsapp: true,
      deliveryAddonPriceArs: 12000,
      invoicingAddonPriceArs: 15000,
    });

    expect(buildUpdatePlanPayload(getPlanFormDefaults(plan, CATALOG), { catalogCodes: CATALOG })).toMatchObject({
      recommended: true,
      sellable: false,
      pricingFeatures: ["KITCHEN", "BRAND"],
      supportOnboarding: "SESSION_FOLLOW_UP",
      supportWhatsapp: true,
      deliveryAddonPriceArs: 12000,
      invoicingAddonPriceArs: 15000,
    });
  });
});
