// The characters of a temporary password. Look-alikes (0/O, 1/l/I) are left out so the admin can
// read it out loud or retype it; every special below is in the backend's accepted set.
const LOWERCASE = "abcdefghijkmnopqrstuvwxyz";
const UPPERCASE = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SPECIALS = "!@#$%*?-_=+.";

const DEFAULT_LENGTH = 16;
const MIN_LENGTH = 8;
const MAX_LENGTH = 128;

/** The special characters the backend's `@ValidPassword` accepts (users/validators/password.validator.ts). */
const BACKEND_SPECIAL_CHARACTERS = /[.!@#$%^&*()_+\-=[\]{};':,<>?/~`|\\]/;

/**
 * Mirrors the backend's `@ValidPassword` rule: 6 to 128 characters with a lowercase letter, an
 * uppercase letter, a digit and a special character.
 */
export const satisfiesBackendPasswordRules = (value: string): boolean =>
  value.length >= 6 &&
  value.length <= 128 &&
  /[a-z]/.test(value) &&
  /[A-Z]/.test(value) &&
  /[0-9]/.test(value) &&
  BACKEND_SPECIAL_CHARACTERS.test(value);

/** A uniform integer in [0, max) from the OS random source (rejection sampling: no modulo bias). */
const randomBelow = (max: number): number => {
  const range = 0x100000000;
  const limit = range - (range % max);
  const buffer = new Uint32Array(1);
  do {
    globalThis.crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % max;
};

const pickFrom = (characters: string): string => characters[randomBelow(characters.length)];

/** Fisher-Yates with the secure source, in place. */
const shuffle = (characters: string[]): string[] => {
  for (let i = characters.length - 1; i > 0; i -= 1) {
    const j = randomBelow(i + 1);
    [characters[i], characters[j]] = [characters[j], characters[i]];
  }
  return characters;
};

/**
 * A strong temporary password that always satisfies the backend's password rule. It uses
 * `crypto.getRandomValues` (never `Math.random`) and guarantees one character of each class.
 */
export const generateTemporaryPassword = (length: number = DEFAULT_LENGTH): string => {
  if (!Number.isInteger(length) || length < MIN_LENGTH || length > MAX_LENGTH) {
    throw new RangeError(`The password length must be an integer from ${MIN_LENGTH} to ${MAX_LENGTH}`);
  }

  const all = LOWERCASE + UPPERCASE + DIGITS + SPECIALS;
  const characters = [pickFrom(LOWERCASE), pickFrom(UPPERCASE), pickFrom(DIGITS), pickFrom(SPECIALS)];
  while (characters.length < length) characters.push(pickFrom(all));

  return shuffle(characters).join("");
};
