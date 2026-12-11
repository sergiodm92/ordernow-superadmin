import { describe, expect, it } from "vitest";
import {
  CONTACT_LIMITS,
  CONTACT_MESSAGES,
  type ContactFormValues,
  buildContactPayload,
  contactSchema,
  getContactFormDefaults,
} from "@/modules/admin/validations/contactValidation";
import type { ContactInfo } from "@/modules/admin/types/platformSettings";

const saved: ContactInfo = {
  email: "hola@ordernow.com",
  phone: "+54 11 5555-0100",
  phoneHours: "Lun-Vie 9:00 - 18:00",
  whatsappDisplay: "+54 11 5555-0200",
  whatsappNumber: "5491155550200",
  officeAddressEs: "Av. Corrientes 1234, Piso 8\nBuenos Aires, Argentina",
  officeAddressEn: "Av. Corrientes 1234, Floor 8\nBuenos Aires, Argentina",
  updatedAt: "2026-12-10T15:00:00.000Z",
};

const values = (overrides: Partial<ContactFormValues> = {}): ContactFormValues => ({
  ...getContactFormDefaults(saved),
  ...overrides,
});

const errorsOf = (input: unknown): Record<string, string> => {
  const result = contactSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message]));
};

describe("getContactFormDefaults", () => {
  it("toma lo guardado", () => {
    expect(getContactFormDefaults(saved)).toEqual({
      email: "hola@ordernow.com",
      phone: "+54 11 5555-0100",
      phoneHours: "Lun-Vie 9:00 - 18:00",
      whatsappDisplay: "+54 11 5555-0200",
      whatsappNumber: "5491155550200",
      officeAddressEs: "Av. Corrientes 1234, Piso 8\nBuenos Aires, Argentina",
      officeAddressEn: "Av. Corrientes 1234, Floor 8\nBuenos Aires, Argentina",
    });
  });

  it("lo que no hay (null) o sin datos todavía queda en blanco", () => {
    const defaults = getContactFormDefaults({ ...saved, phoneHours: null, officeAddressEn: null });

    expect(defaults.phoneHours).toBe("");
    expect(defaults.officeAddressEn).toBe("");
    expect(Object.values(getContactFormDefaults())).toEqual(["", "", "", "", "", "", ""]);
  });
});

describe("contactSchema", () => {
  it("acepta lo guardado y también todo vacío (borrar todo es válido)", () => {
    expect(contactSchema.safeParse(values()).success).toBe(true);
    expect(contactSchema.safeParse(getContactFormDefaults()).success).toBe(true);
  });

  it.each(["hola", "hola@", "hola@ordernow", "a b@ordernow.com"])("rechaza el email %s", (email) => {
    expect(errorsOf(values({ email })).email).toBe(CONTACT_MESSAGES.email);
  });

  it("acepta un email válido aunque tenga espacios alrededor, y vacío", () => {
    expect(contactSchema.safeParse(values({ email: "  hola@ordernow.com " })).success).toBe(true);
    expect(contactSchema.safeParse(values({ email: "" })).success).toBe(true);
  });

  it("el email no puede superar los 255 caracteres", () => {
    const long = `${"a".repeat(250)}@ordernow.com`;
    expect(errorsOf(values({ email: long })).email).toBe("No puede superar los 255 caracteres.");
  });

  it.each(["5491155550200", "12345678", "123456789012345"])("acepta el número de WhatsApp %s", (whatsappNumber) => {
    expect(contactSchema.safeParse(values({ whatsappNumber })).success).toBe(true);
  });

  it.each(["+5491155550200", "54 9 11 5555 0200", "1234567", "1234567890123456", "549-11-5555", "abc12345678"])(
    "rechaza el número de WhatsApp %s: solo dígitos, de 8 a 15",
    (whatsappNumber) => {
      expect(errorsOf(values({ whatsappNumber })).whatsappNumber).toBe(CONTACT_MESSAGES.whatsappNumber);
    }
  );

  it("el número vacío es válido: borra el link de WhatsApp", () => {
    expect(contactSchema.safeParse(values({ whatsappNumber: "" })).success).toBe(true);
  });

  it("respeta los topes del backend en cada texto", () => {
    expect(CONTACT_LIMITS).toEqual({ email: 255, phone: 60, phoneHours: 120, whatsappDisplay: 60, office: 300 });
    const errors = errorsOf(
      values({
        phone: "1".repeat(61),
        phoneHours: "h".repeat(121),
        whatsappDisplay: "w".repeat(61),
        officeAddressEs: "o".repeat(301),
        officeAddressEn: "o".repeat(301),
      })
    );
    expect(Object.keys(errors).sort()).toEqual(["officeAddressEn", "officeAddressEs", "phone", "phoneHours", "whatsappDisplay"]);
    expect(
      contactSchema.safeParse(
        values({ phone: "1".repeat(60), phoneHours: "h".repeat(120), officeAddressEs: "o".repeat(300) })
      ).success
    ).toBe(true);
  });

  it("los topes miden el texto recortado, que es el que viaja", () => {
    expect(contactSchema.safeParse(values({ phone: `${"1".repeat(60)}   ` })).success).toBe(true);
  });
});

describe("buildContactPayload", () => {
  it("sin cambios no manda ningún campo", () => {
    expect(buildContactPayload(values(), saved)).toEqual({});
  });

  it("manda solo lo que cambió", () => {
    expect(buildContactPayload(values({ phone: "+54 11 4444-0000", email: "ventas@ordernow.com" }), saved)).toEqual({
      phone: "+54 11 4444-0000",
      email: "ventas@ordernow.com",
    });
  });

  it("un campo vaciado (o de puros espacios) viaja como null: el backend lo borra", () => {
    expect(buildContactPayload(values({ phoneHours: "", whatsappDisplay: "   " }), saved)).toEqual({
      phoneHours: null,
      whatsappDisplay: null,
    });
  });

  it("recorta los espacios de los costados y conserva los saltos de línea de adentro", () => {
    const payload = buildContactPayload(values({ officeAddressEs: "  Calle 1\nCiudad  " }), saved);

    expect(payload).toEqual({ officeAddressEs: "Calle 1\nCiudad" });
  });

  it("lo que ya era null y sigue vacío no viaja", () => {
    expect(
      buildContactPayload(values({ officeAddressEn: "" }), { ...saved, officeAddressEn: null })
    ).toEqual({});
  });

  it("un dato que no estaba y se escribe viaja con su valor", () => {
    expect(buildContactPayload(values({ phoneHours: "Todo el día" }), { ...saved, phoneHours: null })).toEqual({
      phoneHours: "Todo el día",
    });
  });

  it("sin lo guardado todavía manda todo lo escrito", () => {
    expect(buildContactPayload(values({ email: "a@b.com", phone: "", whatsappNumber: "", officeAddressEs: "", officeAddressEn: "", phoneHours: "", whatsappDisplay: "" }))).toEqual({
      email: "a@b.com",
    });
  });
});
