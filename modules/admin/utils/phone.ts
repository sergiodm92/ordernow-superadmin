/**
 * Establishment phone. `POST /establishments` takes any string but `PUT /establishments/{id}`
 * enforces `^\+?[0-9-]+$` (max 15), so an establishment created with spaces could never be edited.
 * The form sanitizes and validates with the stricter update rule on both create and edit.
 */
const ESTABLISHMENT_PHONE_PATTERN = /^\+?[0-9-]+$/;
const ESTABLISHMENT_PHONE_MAX_LENGTH = 15;

export const ESTABLISHMENT_PHONE_ERROR =
  "Teléfono inválido: usa solo números y guiones, con un + al inicio si hace falta (máximo 15 caracteres)";

/** Drops what people type for readability (spaces, dots and parentheses) and keeps the rest as is. */
export const sanitizeEstablishmentPhone = (raw: string): string => raw.replace(/[\s().]/g, "");

export const isValidEstablishmentPhone = (raw: string): boolean => {
  const phone = sanitizeEstablishmentPhone(raw);
  return phone.length <= ESTABLISHMENT_PHONE_MAX_LENGTH && ESTABLISHMENT_PHONE_PATTERN.test(phone);
};

/**
 * User phone (`phoneNumber` of POST /auth/register and PUT /users/{id}): up to 20 characters,
 * starting with a digit or `+`, then digits, spaces, `-`, `.`, `(` or `)`. Empty is allowed.
 */
export const USER_PHONE_PATTERN = /^[+\d][\d\s\-().]{0,19}$/;

export const USER_PHONE_ERROR =
  "Teléfono inválido: empieza con un número o +, y usa solo números, espacios, - . ( ) (máximo 20 caracteres)";

export const isValidUserPhone = (raw: string): boolean => raw === "" || USER_PHONE_PATTERN.test(raw);
