import * as Yup from "yup";

// Mirrors the backend's @ValidPassword (src/modules/users/validators/password.validator.ts):
// 6-128 chars with a lowercase letter, an uppercase letter, a digit and one special character
// from .!@#$%^&*()_+-=[]{};':,<>?/~`|\ (every other character is allowed too).
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_SPECIAL_CHARS_REGEX = /[.!@#$%^&*()_+\-=[\]{};':,<>?/~`|\\]/;

export const PASSWORD_RULE_MESSAGE =
  "La nueva contraseña debe contener al menos una mayúscula, una minúscula, un número y un carácter especial";

export const loginSchema = Yup.object().shape({
  email: Yup.string().email("Correo inválido").required("El correo es obligatorio"),
  // No length rule here: the backend accepts any password at login (the first admin is bootstrapped
  // with whatever password is submitted), so a client-side minimum would lock that account out.
  password: Yup.string().required("La contraseña es obligatoria"),
});

export const changePasswordWith2FASchema = Yup.object().shape({
  currentPassword: Yup.string().required("La contraseña actual es obligatoria"),
  newPassword: Yup.string()
    .min(PASSWORD_MIN_LENGTH, `La nueva contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`)
    .max(PASSWORD_MAX_LENGTH, `La nueva contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres`)
    .matches(/[a-z]/, PASSWORD_RULE_MESSAGE)
    .matches(/[A-Z]/, PASSWORD_RULE_MESSAGE)
    .matches(/[0-9]/, PASSWORD_RULE_MESSAGE)
    .matches(PASSWORD_SPECIAL_CHARS_REGEX, PASSWORD_RULE_MESSAGE)
    .required("La nueva contraseña es obligatoria"),
  confirmPassword: Yup.string().oneOf([Yup.ref("newPassword")], "Las contraseñas no coinciden").required("La confirmación de contraseña es obligatoria"),
});

export const verifyChangePasswordCodeSchema = Yup.object().shape({
  code: Yup.string()
    .matches(/^[0-9]{6}$/, "El código debe tener 6 dígitos")
    .required("El código es obligatorio"),
});
