"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { FormField } from "@/components/common/FormField";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useEstablishmentsList } from "@/modules/admin/hooks/useEstablishmentsList";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import { createNotification } from "../services/notificationService";
import type { CreateNotificationPayload, NotificationAudience } from "../types/notification";

export const NOTIFICATION_TITLE_MAX_LENGTH = 150;
export const NOTIFICATION_BODY_MAX_LENGTH = 1000;

const AUDIENCES: { value: NotificationAudience; label: string; help: string }[] = [
  {
    value: "PLATFORM",
    label: "Todos los dueños de la plataforma",
    help: "Les llega a todos los dueños de restaurantes. Solo un superadministrador puede enviarla.",
  },
  {
    value: "ESTABLISHMENT",
    label: "Un establecimiento",
    help: "Les llega al dueño y al personal activo del establecimiento elegido. Nadie fuera de él la recibe.",
  },
];

/** Why a send failed, in words for the admin (the backend's own text is English and aimed at developers). */
const getSendErrorMessage = (error: unknown): string => {
  switch (getApiErrorStatus(error)) {
    case 400:
      return "El servidor rechazó los datos de la notificación. Revisa el título, el mensaje y el establecimiento.";
    case 403:
      return "No tienes permiso para enviar esta notificación.";
    case 404:
      return "El establecimiento elegido ya no existe.";
    case undefined:
      return "No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.";
    default:
      return "No se pudo enviar la notificación. Intenta nuevamente.";
  }
};

interface FormErrors {
  title?: string;
  body?: string;
  establishment?: string;
}

/**
 * "Nueva notificación": writes a notification and picks who gets it, all the owners of the
 * platform or the owner and staff of one establishment (which is chosen from a list, never typed
 * as an id).
 */
export function CreateNotificationDialog({ defaultAudience = "PLATFORM" }: { defaultAudience?: NotificationAudience }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<NotificationAudience>(defaultAudience);
  const [establishmentId, setEstablishmentId] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const needsEstablishment = audience === "ESTABLISHMENT";
  const establishments = useEstablishmentsList(open && needsEstablishment);
  const options = useMemo(
    () => [...(establishments.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [establishments.data]
  );
  const help = AUDIENCES.find((item) => item.value === audience)?.help;

  const reset = () => {
    setTitle("");
    setBody("");
    setAudience(defaultAudience);
    setEstablishmentId("");
    setErrors({});
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) reset();
  };

  const validate = (): FormErrors => {
    const found: FormErrors = {};
    if (!title.trim()) found.title = "El título es obligatorio";
    if (!body.trim()) found.body = "El mensaje es obligatorio";
    if (needsEstablishment && !establishmentId) found.establishment = "Elige un establecimiento";
    return found;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    // `establishmentId` only goes with ESTABLISHMENT: the backend rejects keys it does not know.
    const payload: CreateNotificationPayload = { title: title.trim(), body: body.trim(), type: audience };
    if (needsEstablishment) payload.establishmentId = Number(establishmentId);

    setIsSubmitting(true);
    try {
      await createNotification(payload);
      toast.success("Notificación enviada");
      handleOpenChange(false);
    } catch (error) {
      toast.error(getSendErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Nueva notificación"
      description="Escribe el aviso y elige quién lo recibe."
      onSubmit={handleSubmit}
      submitLabel="Enviar notificación"
      isSubmitting={isSubmitting}
      noValidate
      trigger={
        <Button variant="brand" className="rounded-xl">
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          Nueva notificación
        </Button>
      }
    >
      <FormField label="Destinatarios" htmlFor="notification-audience">
        <Select
          value={audience}
          onValueChange={(value) => {
            setAudience(value as NotificationAudience);
            setErrors((current) => ({ ...current, establishment: undefined }));
          }}
        >
          <SelectTrigger id="notification-audience" className={FORM_INPUT_CLASS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AUDIENCES.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{help}</p>
      </FormField>

      {needsEstablishment && (
        <FormField
          label="Establecimiento"
          htmlFor="notification-establishment"
          error={errors.establishment}
          errorId="notification-establishment-error"
        >
          <Select value={establishmentId} onValueChange={setEstablishmentId} disabled={establishments.isPending}>
            <SelectTrigger
              id="notification-establishment"
              className={FORM_INPUT_CLASS}
              aria-invalid={errors.establishment ? true : undefined}
              aria-describedby={errors.establishment ? "notification-establishment-error" : undefined}
            >
              <SelectValue
                placeholder={
                  establishments.isPending
                    ? "Cargando establecimientos..."
                    : establishments.isError
                      ? "No se pudieron cargar"
                      : "Elige un establecimiento"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {options.map((establishment) => (
                <SelectItem key={establishment.id} value={String(establishment.id)}>
                  {establishment.name}
                  {establishment.city ? ` · ${establishment.city}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {establishments.isError && (
            <p role="status" className="text-xs text-zinc-500 dark:text-zinc-400">
              No se pudo cargar la lista de establecimientos.{" "}
              <button
                type="button"
                onClick={() => establishments.refetch()}
                className="font-medium text-brand-dark underline-offset-2 hover:underline dark:text-brand-lighter"
              >
                Reintentar
              </button>
            </p>
          )}
        </FormField>
      )}

      <FormField label="Título" htmlFor="notification-title" error={errors.title} errorId="notification-title-error">
        <Input
          id="notification-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Título de la notificación"
          maxLength={NOTIFICATION_TITLE_MAX_LENGTH}
          autoComplete="off"
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? "notification-title-error" : undefined}
          className={FORM_INPUT_CLASS}
        />
      </FormField>

      <FormField label="Mensaje" htmlFor="notification-body" error={errors.body} errorId="notification-body-error">
        <Textarea
          id="notification-body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Mensaje de la notificación"
          maxLength={NOTIFICATION_BODY_MAX_LENGTH}
          rows={4}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby={errors.body ? "notification-body-error" : undefined}
          className={FORM_INPUT_CLASS}
        />
        <p
          className={cn(
            "text-right text-xs",
            body.length >= NOTIFICATION_BODY_MAX_LENGTH ? "text-red-600 dark:text-red-400" : "text-zinc-500 dark:text-zinc-400"
          )}
        >
          {body.length}/{NOTIFICATION_BODY_MAX_LENGTH}
        </p>
      </FormField>
    </FormDialog>
  );
}
