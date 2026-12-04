import { isAxiosError } from "axios";
import { getApiErrorCode, getApiErrorContext, getApiErrorStatus } from "./apiError";

/** Spanish texts of the invoicing module dialog (the panel has no i18n). */
export const FISCAL_MODULE_TEXT = {
  action: "Facturación electrónica",
  actionLabel: (name: string) => `Facturación electrónica de ${name}`,
  title: (name: string) => `Facturación electrónica de ${name}`,
  description:
    "Habilita o deshabilita el módulo de facturación electrónica (ARCA) de este establecimiento.",
  loading: "Cargando el estado del módulo de facturación electrónica",
  stateLabel: "Estado",
  enabled: "Habilitado",
  disabled: "Deshabilitado",
  lastChangeLabel: "Último cambio",
  neverEnabled: "Nunca se habilitó",
  profileLabel: "Perfil fiscal",
  enable: "Habilitar",
  disable: "Deshabilitar",
  cancel: "Cancelar",
  close: "Cerrar",
  retry: "Reintentar",
  sending: "Aplicando...",
  confirmEnableTitle: "Confirmar habilitación",
  confirmDisableTitle: "Confirmar deshabilitación",
  confirmEnable: "Sí, habilitar",
  confirmDisable: "Sí, deshabilitar",
  establishmentLine: (name: string, id: number) => `Establecimiento: ${name} (ID ${id})`,
  enableConsequences: [
    "Los administradores del establecimiento verán \"Facturación electrónica\" en Configuración, y los administradores y cajeros verán las pantallas de facturación.",
    "El perfil fiscal comienza en Homologación (pruebas, sin validez fiscal).",
    "Más adelante, el administrador del establecimiento elige Producción, si la plataforma lo permite.",
  ],
  disableConsequences: [
    "El módulo desaparece para el establecimiento de inmediato: se ocultan todas las pantallas y acciones fiscales.",
    "No se borra ningún dato (perfil, certificados, comprobantes); vuelven a estar disponibles al habilitarlo otra vez.",
    "Si hay comprobantes en proceso, la deshabilitación puede ser rechazada.",
  ],
  successEnabled: (name: string) => `Facturación electrónica habilitada para ${name}`,
  successDisabled: (name: string) => `Facturación electrónica deshabilitada para ${name}`,
} as const;

const PROFILE_STATUS_TEXT: Record<string, string> = {
  NOT_CONFIGURED: "Sin configurar",
  CSR_GENERATED: "Solicitud de certificado generada",
  CERTIFICATE_UPLOADED: "Certificado cargado, conexión sin probar",
  READY: "Listo para emitir",
  SUSPENDED: "Suspendido (certificado vencido o revocado)",
};

/** The profile state as text; an unknown value is shown as received. */
export const profileStatusText = (status: string | null): string =>
  status === null ? "Sin perfil fiscal" : (PROFILE_STATUS_TEXT[status] ?? status);

/** "Último cambio" value: who and when (es-AR, browser time zone), or "Nunca se habilitó". */
export const lastChangeText = (changedBy: string | null, changedAt: string | null): string => {
  if (changedBy === null && changedAt === null) return FISCAL_MODULE_TEXT.neverEnabled;
  const when = changedAt ? new Date(changedAt).toLocaleString("es-AR") : "";
  return [changedBy, when].filter(Boolean).join(", ");
};

export interface FiscalModuleErrorOutcome {
  message: string;
  /** The state must be read again before the person can act. */
  reread: boolean;
}

const inFlightText = (count: unknown): string => {
  const n = typeof count === "number" && Number.isFinite(count) ? count : null;
  const documents = n === null ? "comprobantes" : n === 1 ? "1 comprobante" : `${n} comprobantes`;
  return `No se puede deshabilitar: el establecimiento tiene ${documents} en curso (pendientes, enviándose o sin confirmar por ARCA). Espere a que se resuelvan y vuelva a intentar.`;
};

/**
 * Maps a failed fiscal admin call to its Spanish text. The backend `message` (English) is never shown.
 * 401 never reaches here: the axios interceptor refreshes the session.
 */
export const fiscalModuleErrorOutcome = (error: unknown): FiscalModuleErrorOutcome => {
  if (isAxiosError(error) && !error.response) {
    return { message: "No se obtuvo respuesta. Se verifica el estado actual.", reread: true };
  }

  const status = getApiErrorStatus(error);
  const code = getApiErrorCode(error);

  if (status === 409 && code === "FISCAL_DOCUMENTS_IN_FLIGHT") {
    return { message: inFlightText(getApiErrorContext(error)?.count), reread: true };
  }
  if (status === 403 && code !== "FISCAL_MODULE_DISABLED") {
    return { message: "No tiene permiso para esta acción.", reread: false };
  }
  if (status === 404) {
    return {
      message:
        "No se encontró el establecimiento, o el servidor todavía no tiene el módulo de facturación electrónica.",
      reread: false,
    };
  }
  if (status === 400) return { message: "No se pudo aplicar el cambio.", reread: false };
  if (status === 429 || (status !== undefined && status >= 500 && code !== "FISCAL_UNAVAILABLE")) {
    return { message: "No se pudo completar la operación. Intente de nuevo en un momento.", reread: true };
  }
  return { message: "No se pudo completar la operación.", reread: true };
};
