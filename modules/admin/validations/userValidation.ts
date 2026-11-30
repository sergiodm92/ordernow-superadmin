import * as yup from "yup";
import { USER_PHONE_ERROR, isValidUserPhone } from "../utils/phone";

const email = yup.string().trim().email("Email inválido").required("El email es requerido");

// The backend's RegisterDto takes 2 to 50 characters; PUT /users/{id} only asks for a string, so the
// edit form just requires a value and keeps the same upper bound.
const phoneNumber = yup
  .string()
  .trim()
  .default("")
  .test("user-phone", USER_PHONE_ERROR, (value) => isValidUserPhone(value ?? ""));

export const createUserSchema = yup.object({
  email,
  firstName: yup.string().trim().required("El nombre es requerido").min(2, "Mínimo 2 caracteres").max(50, "Máximo 50 caracteres"),
  lastName: yup.string().trim().required("El apellido es requerido").min(2, "Mínimo 2 caracteres").max(50, "Máximo 50 caracteres"),
  phoneNumber,
  roles: yup.array(yup.string().required()).min(1, "Selecciona al menos un rol").required("Selecciona al menos un rol"),
});

export type CreateUserFormValues = yup.InferType<typeof createUserSchema>;

export const editUserSchema = yup.object({
  email,
  firstName: yup.string().trim().required("El nombre es requerido").max(50, "Máximo 50 caracteres"),
  lastName: yup.string().trim().required("El apellido es requerido").max(50, "Máximo 50 caracteres"),
  phoneNumber,
});

export type EditUserFormValues = yup.InferType<typeof editUserSchema>;
