import { getApiErrorMessage, getApiErrorStatus } from "./apiError";

// The delete calls of permissions, roles and plans skip the interceptor's toast (`skipErrorToast`):
// the backend's own message for a refused delete is in English and says nothing about what to do
// ("Data integrity violation"). These turn it into Spanish with the next step. Anything else keeps
// the backend's message.

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;

/** DELETE /permissions/{id} answers 409 while any role still grants the permission. */
export const getPermissionDeleteErrorMessage = (error: unknown): string => {
  if (getApiErrorStatus(error) === HTTP_CONFLICT) {
    return "No se puede eliminar el permiso: algún rol todavía lo otorga. Quítaselo primero desde Roles.";
  }
  return getApiErrorMessage(error, "No se pudo eliminar el permiso. Intenta nuevamente.");
};

/**
 * DELETE /roles/{id} answers 409 while the role still grants permissions (the delete does not detach
 * them) and 400 `Cannot delete the role because it is assigned to users`.
 */
export const getRoleDeleteErrorMessage = (error: unknown): string => {
  const status = getApiErrorStatus(error);
  if (status === HTTP_CONFLICT) {
    return "No se puede eliminar el rol: todavía otorga permisos. Edítalo, desmarca todos los permisos y guarda; después podrás eliminarlo.";
  }
  const message = getApiErrorMessage(error, "No se pudo eliminar el rol. Intenta nuevamente.");
  if (status === HTTP_BAD_REQUEST && /assigned to users/i.test(message)) {
    return "No se puede eliminar el rol: hay usuarios que lo tienen asignado.";
  }
  return message;
};

/** DELETE /plans/{id} answers 409 while a subscription or a subscription checkout still uses the plan. */
export const getPlanDeleteErrorMessage = (error: unknown): string => {
  if (getApiErrorStatus(error) === HTTP_CONFLICT) {
    return "No se puede eliminar el plan: todavía hay suscripciones o intentos de pago que lo usan. Desactívalo con el interruptor «Activo» al editarlo.";
  }
  return getApiErrorMessage(error, "No se pudo eliminar el plan. Intenta nuevamente.");
};
