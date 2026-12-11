import * as z from "zod";
import type { ContactInfo, UpdateContactInfoPayload } from "../types/platformSettings";

/** Los topes del backend (UpdateContactInfoDto). Con más, el PUT responde 400. */
export const CONTACT_LIMITS = {
  email: 255,
  phone: 60,
  phoneHours: 120,
  whatsappDisplay: 60,
  office: 300,
} as const;

export const CONTACT_MESSAGES = {
  email: "Ingresá un email válido (ej. hola@ordernow.com).",
  whatsappNumber:
    "Solo dígitos, de 8 a 15, con el código de país y sin espacios ni signos (en Argentina: 5491155550200).",
} as const;

const tooLong = (max: number) => `No puede superar los ${max} caracteres.`;

/** El texto de un campo opcional. Se mide recortado, porque así viaja; vacío es "borrar el dato". */
const optionalText = (max: number) => z.string().refine((text) => text.trim().length <= max, tooLong(max));

const WHATSAPP_NUMBER = /^\d{8,15}$/;

/** Los campos del formulario son todos texto: vacío = sin dato (la página pública deja de mostrar esa fila). */
export const contactSchema = z.object({
  email: optionalText(CONTACT_LIMITS.email).refine(
    (text) => text.trim() === "" || z.string().email().safeParse(text.trim()).success,
    CONTACT_MESSAGES.email
  ),
  phone: optionalText(CONTACT_LIMITS.phone),
  phoneHours: optionalText(CONTACT_LIMITS.phoneHours),
  whatsappDisplay: optionalText(CONTACT_LIMITS.whatsappDisplay),
  whatsappNumber: z
    .string()
    .refine((text) => text.trim() === "" || WHATSAPP_NUMBER.test(text.trim()), CONTACT_MESSAGES.whatsappNumber),
  officeAddressEs: optionalText(CONTACT_LIMITS.office),
  officeAddressEn: optionalText(CONTACT_LIMITS.office),
});

export type ContactFormValues = z.infer<typeof contactSchema>;

const CONTACT_FIELDS = [
  "email",
  "phone",
  "phoneHours",
  "whatsappDisplay",
  "whatsappNumber",
  "officeAddressEs",
  "officeAddressEn",
] as const satisfies readonly (keyof ContactFormValues)[];

/** Valores iniciales: lo guardado; lo que no hay, campo vacío. */
export function getContactFormDefaults(info?: ContactInfo): ContactFormValues {
  const value = (field: (typeof CONTACT_FIELDS)[number]) => info?.[field] ?? "";
  return {
    email: value("email"),
    phone: value("phone"),
    phoneHours: value("phoneHours"),
    whatsappDisplay: value("whatsappDisplay"),
    whatsappNumber: value("whatsappNumber"),
    officeAddressEs: value("officeAddressEs"),
    officeAddressEn: value("officeAddressEn"),
  };
}

/** Un campo escrito como lo guarda el backend: sin espacios en los costados y, vacío, `null` (borra el dato). */
const normalize = (text: string): string | null => {
  const trimmed = text.trim();
  return trimmed === "" ? null : trimmed;
};

/**
 * Cuerpo de PUT /platform-settings/contact: solo los campos que cambiaron respecto de lo guardado (lo que no
 * viaja el backend lo deja como está), y un campo vaciado viaja como `null`, que lo borra.
 */
export function buildContactPayload(values: ContactFormValues, saved?: ContactInfo): UpdateContactInfoPayload {
  const payload: UpdateContactInfoPayload = {};
  for (const field of CONTACT_FIELDS) {
    const next = normalize(values[field]);
    if (next !== (saved?.[field] ?? null)) payload[field] = next;
  }
  return payload;
}
