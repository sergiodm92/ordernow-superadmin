import { describe, expect, it } from "vitest";
import {
  GRANT_REASON_MAX_LENGTH,
  toCreateGrantsBody,
  validateCreateGrant,
  validateReason,
  CLAIM_REJECT_REASON_MAX_LENGTH,
  type CreateGrantForm,
} from "@/modules/billing/validations/grantValidation";

const now = new Date(2026, 11, 4, 18, 30);

const freePeriod = (overrides: Partial<CreateGrantForm> = {}): CreateGrantForm => ({
  establishmentIds: [12],
  type: "FREE_PERIOD",
  planType: "PRO",
  percent: "",
  startsAt: "",
  endMode: "months",
  months: "3",
  endsAt: "",
  reason: "Socio de lanzamiento",
  ...overrides,
});

const discount = (overrides: Partial<CreateGrantForm> = {}): CreateGrantForm =>
  freePeriod({ type: "PERCENT_DISCOUNT", planType: "", percent: "50", months: "6", ...overrides });

describe("validateCreateGrant", () => {
  it("meses gratis y descuento completos no tienen errores", () => {
    expect(validateCreateGrant(freePeriod(), now)).toEqual({});
    expect(validateCreateGrant(discount(), now)).toEqual({});
  });

  it("hace falta al menos un restaurante, y no más de 50", () => {
    expect(validateCreateGrant(freePeriod({ establishmentIds: [] }), now).establishmentIds).toMatch(/al menos un restaurante/);
    const fiftyOne = Array.from({ length: 51 }, (_, index) => index + 1);
    expect(validateCreateGrant(freePeriod({ establishmentIds: fiftyOne }), now).establishmentIds).toMatch(/50/);
    expect(validateCreateGrant(freePeriod({ establishmentIds: fiftyOne.slice(0, 50) }), now).establishmentIds).toBeUndefined();
  });

  it("meses gratis exige el plan; el porcentaje no se mira", () => {
    const errors = validateCreateGrant(freePeriod({ planType: "", percent: "999" }), now);

    expect(errors.planType).toMatch(/plan/);
    expect(errors.percent).toBeUndefined();
  });

  it.each(["", "0", "100", "-5", "10.5", "abc"])("un descuento de %j no es válido: es de 1 a 99 y el 100 es 'Meses gratis'", (percent) => {
    const message = validateCreateGrant(discount({ percent }), now).percent;

    expect(message).toBeTruthy();
    if (percent !== "") expect(message).toMatch(/Meses gratis/);
  });

  it.each(["1", "99"])("un descuento de %s %% sí", (percent) => {
    expect(validateCreateGrant(discount({ percent }), now).percent).toBeUndefined();
  });

  it("el descuento no pide plan", () => {
    expect(validateCreateGrant(discount({ planType: "" }), now).planType).toBeUndefined();
  });

  it.each(["", "0", "37", "1.5", "abc"])("%j meses no es una duración válida (1 a 36)", (months) => {
    expect(validateCreateGrant(freePeriod({ months }), now).months).toMatch(/1 a 36/);
  });

  it("hasta una fecha: tiene que terminar en el futuro y después de empezar", () => {
    const byDate = (overrides: Partial<CreateGrantForm>) => freePeriod({ endMode: "date", months: "", ...overrides });

    expect(validateCreateGrant(byDate({ endsAt: "" }), now).endsAt).toMatch(/último día/);
    expect(validateCreateGrant(byDate({ endsAt: "2026-12-03" }), now).endsAt).toMatch(/futuro/);
    // Today is the last day covered: it ends at the start of tomorrow, which is ahead.
    expect(validateCreateGrant(byDate({ endsAt: "2026-12-04" }), now).endsAt).toBeUndefined();
    expect(validateCreateGrant(byDate({ startsAt: "2027-02-01", endsAt: "2027-01-15" }), now).endsAt).toMatch(/después de empezar/);
    expect(validateCreateGrant(byDate({ startsAt: "2027-01-01", endsAt: "2027-03-31" }), now).endsAt).toBeUndefined();
  });

  it("por meses: un inicio tan pasado que la bonificación ya habría terminado se rechaza en español (el backend lo rechaza en inglés)", () => {
    // 3 months from 2026-08-01 end on 2026-11-01, before "now" (2026-12-04).
    const past = validateCreateGrant(freePeriod({ startsAt: "2026-08-01", months: "3" }), now);
    expect(past.startsAt).toMatch(/ya habría terminado/);
    expect(past.months).toBeUndefined();
  });

  it("por meses: un inicio pasado que todavía cubre hoy se acepta, igual que uno de hoy, uno vacío o uno futuro", () => {
    // 6 months from 2026-08-01 run until 2027-02-01.
    expect(validateCreateGrant(freePeriod({ startsAt: "2026-08-01", months: "6" }), now).startsAt).toBeUndefined();
    expect(validateCreateGrant(freePeriod({ startsAt: "", months: "1" }), now).startsAt).toBeUndefined();
    expect(validateCreateGrant(freePeriod({ startsAt: "2026-12-04", months: "1" }), now).startsAt).toBeUndefined();
    expect(validateCreateGrant(freePeriod({ startsAt: "2027-06-01", months: "1" }), now).startsAt).toBeUndefined();
  });

  it("por meses: justo en el borde (termina exactamente ahora) se rechaza", () => {
    // 2026-09-04 00:00 + 3 months = 2026-12-04 00:00, before 18:30; 2026-09-05 + 3 months = 2026-12-05, ahead.
    expect(validateCreateGrant(freePeriod({ startsAt: "2026-09-04", months: "3" }), now).startsAt).toMatch(/ya habría terminado/);
    expect(validateCreateGrant(freePeriod({ startsAt: "2026-09-05", months: "3" }), now).startsAt).toBeUndefined();
  });

  it("por meses con la duración inválida, avisa de la duración y no inventa el error del inicio", () => {
    const errors = validateCreateGrant(freePeriod({ startsAt: "2026-08-01", months: "0" }), now);
    expect(errors.months).toMatch(/1 a 36/);
    expect(errors.startsAt).toBeUndefined();
  });

  it("por fecha, el inicio pasado no entra en esta regla (la fecha de fin ya se valida aparte)", () => {
    const byDate = freePeriod({ endMode: "date", months: "", startsAt: "2026-08-01", endsAt: "2027-01-31" });
    expect(validateCreateGrant(byDate, now).startsAt).toBeUndefined();
  });

  it("el inicio, si se escribe, es una fecha real", () => {
    expect(validateCreateGrant(freePeriod({ startsAt: "2026-02-30" }), now).startsAt).toMatch(/no es una fecha válida/);
  });

  it("el motivo es obligatorio (recortado) y tiene tope de 255", () => {
    expect(validateCreateGrant(freePeriod({ reason: "   " }), now).reason).toMatch(/obligatorio/);
    expect(validateCreateGrant(freePeriod({ reason: "x".repeat(GRANT_REASON_MAX_LENGTH + 1) }), now).reason).toMatch(/255/);
    expect(validateCreateGrant(freePeriod({ reason: "x".repeat(GRANT_REASON_MAX_LENGTH) }), now).reason).toBeUndefined();
  });
});

describe("toCreateGrantsBody", () => {
  it("meses gratis: lleva planType y NUNCA percent; por meses lleva months y NUNCA endsAt (el backend rechaza las claves que no declara)", () => {
    const body = toCreateGrantsBody(freePeriod({ percent: "50" }), now);

    expect(body).toEqual({ establishmentIds: [12], type: "FREE_PERIOD", planType: "PRO", months: 3, reason: "Socio de lanzamiento" });
    expect(body).not.toHaveProperty("percent");
    expect(body).not.toHaveProperty("endsAt");
    expect(body).not.toHaveProperty("startsAt");
  });

  it("descuento: lleva percent y NUNCA planType", () => {
    const body = toCreateGrantsBody(discount({ planType: "PRO" }), now);

    expect(body).toEqual({ establishmentIds: [12], type: "PERCENT_DISCOUNT", percent: 50, months: 6, reason: "Socio de lanzamiento" });
    expect(body).not.toHaveProperty("planType");
  });

  it("por fecha lleva endsAt (el comienzo del día siguiente al último) y NUNCA months", () => {
    const body = toCreateGrantsBody(freePeriod({ endMode: "date", endsAt: "2027-03-31" }), now);

    expect(body.endsAt).toBe(new Date(2027, 3, 1).toISOString());
    expect(body).not.toHaveProperty("months");
  });

  it("con inicio escrito lo manda como instante con zona; hoy es ahora", () => {
    expect(toCreateGrantsBody(freePeriod({ startsAt: "2026-12-20" }), now).startsAt).toBe(new Date(2026, 11, 20).toISOString());
    expect(toCreateGrantsBody(freePeriod({ startsAt: "2026-12-04" }), now).startsAt).toBe(now.toISOString());
  });

  it("recorta el motivo y no comparte el arreglo de ids con el formulario", () => {
    const form = freePeriod({ reason: "  Lanzamiento  ", establishmentIds: [12, 15] });
    const body = toCreateGrantsBody(form, now);

    expect(body.reason).toBe("Lanzamiento");
    expect(body.establishmentIds).toEqual([12, 15]);
    expect(body.establishmentIds).not.toBe(form.establishmentIds);
  });
});

describe("validateReason", () => {
  it("obligatorio, recortado y de hasta 255 caracteres", () => {
    expect(validateReason("")).toMatch(/obligatorio/);
    expect(validateReason("   ")).toMatch(/obligatorio/);
    expect(validateReason("x".repeat(256))).toMatch(/255/);
    expect(validateReason("Se registró dos veces")).toBeUndefined();
  });

  it("el motivo de rechazar un comprobante admite hasta 500", () => {
    expect(validateReason("x".repeat(500), CLAIM_REJECT_REASON_MAX_LENGTH)).toBeUndefined();
    expect(validateReason("x".repeat(501), CLAIM_REJECT_REASON_MAX_LENGTH)).toBe("El motivo admite hasta 500 caracteres.");
  });
});
