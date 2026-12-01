"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { Megaphone, Plus, Store, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { FormDialog } from "@/components/common/FormDialog";
import { FormField } from "@/components/common/FormField";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useEstablishmentsList } from "@/modules/admin/hooks/useEstablishmentsList";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import { createNotification } from "../services/notificationService";
import type { CreateNotificationPayload, NotificationAudience } from "../types/notification";

export const NOTIFICATION_TITLE_MAX_LENGTH = 150;
export const NOTIFICATION_BODY_MAX_LENGTH = 1000;

interface AudienceOption {
  value: NotificationAudience;
  label: string;
  help: string;
  icon: LucideIcon;
}

// Both options stay on screen: a closed <select> showed only the current one, and the mass send was easy to miss.
const AUDIENCES: AudienceOption[] = [
  {
    value: "PLATFORM",
    label: "Todos los restaurantes",
    help: "Le llega al dueño de cada restaurante de la plataforma, no a su personal. Solo un superadministrador puede enviarla.",
    icon: Megaphone,
  },
  {
    value: "ESTABLISHMENT",
    label: "Un restaurante",
    help: "Le llega al dueño y al personal activo del restaurante elegido. Nadie fuera de él la recibe.",
    icon: Store,
  },
];

const AUDIENCE_LABEL_ID = "notification-audience-label";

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
 * "Nueva notificación": writes a notification and picks who gets it, every restaurant's owner or the
 * owner and staff of one establishment (chosen from a list, never typed as an id). Sending to every
 * restaurant cannot be undone, so it asks for a confirmation first.
 */
export function CreateNotificationDialog({ defaultAudience = "PLATFORM" }: { defaultAudience?: NotificationAudience }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<NotificationAudience>(defaultAudience);
  const [establishmentId, setEstablishmentId] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // What had focus when the confirmation opened, so cancelling it lands back there (Radix would drop it on <body>).
  const focusBeforeConfirm = useRef<HTMLElement | null>(null);

  const needsEstablishment = audience === "ESTABLISHMENT";
  const establishments = useEstablishmentsList(open && needsEstablishment);
  const options = useMemo(
    () => [...(establishments.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [establishments.data]
  );

  const reset = () => {
    setTitle("");
    setBody("");
    setAudience(defaultAudience);
    setEstablishmentId("");
    setErrors({});
    setConfirmOpen(false);
    focusBeforeConfirm.current = null;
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

  const send = async () => {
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
      // Back to the form with what was typed: the message may be about a field, and it can be sent again.
      setConfirmOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    // The mass send is irreversible: it waits for the confirmation. One establishment goes straight out.
    if (audience === "PLATFORM") {
      focusBeforeConfirm.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setConfirmOpen(true);
    } else send();
  };

  return (
    <>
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
        <FormField label="Destinatarios" labelId={AUDIENCE_LABEL_ID}>
          <RadioGroup
            value={audience}
            onValueChange={(value) => {
              setAudience(value as NotificationAudience);
              setErrors((current) => ({ ...current, establishment: undefined }));
            }}
            disabled={isSubmitting}
            aria-labelledby={AUDIENCE_LABEL_ID}
          >
            {AUDIENCES.map(({ value, label, help, icon: Icon }) => {
              const selected = audience === value;
              const labelId = `notification-audience-${value}-label`;
              const helpId = `notification-audience-${value}-help`;
              return (
                <RadioGroupItem
                  key={value}
                  value={value}
                  aria-labelledby={labelId}
                  aria-describedby={helpId}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-xl border p-3 transition-colors",
                    selected
                      ? "border-brand bg-brand/10"
                      : "border-zinc-200 hover:bg-zinc-50 dark:border-white/10 dark:hover:bg-white/5"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                      selected
                        ? "bg-brand/15 text-brand-dark dark:text-brand-lighter"
                        : "bg-zinc-100 text-zinc-500 dark:bg-white/5 dark:text-zinc-400"
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span id={labelId} className="block text-sm font-medium text-zinc-900 dark:text-white">
                      {label}
                    </span>
                    <span id={helpId} className="block text-xs text-zinc-600 dark:text-zinc-400">
                      {help}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                      selected ? "border-brand bg-brand" : "border-zinc-300 dark:border-zinc-600"
                    )}
                  >
                    {selected && <span className="h-1.5 w-1.5 rounded-full bg-brand-foreground" />}
                  </span>
                </RadioGroupItem>
              );
            })}
          </RadioGroup>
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
      {/* A sibling of the form dialog, not a child: a nested modal inside the <form> would bubble its events into it. */}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="¿Enviar a todos los restaurantes?"
        description={`Se enviará “${title.trim()}” al dueño de cada restaurante de la plataforma. Esta acción no se puede deshacer.`}
        confirmLabel="Enviar a todos"
        isLoading={isSubmitting}
        onConfirm={send}
        onCloseAutoFocus={(event) => {
          // Cancelled or failed: back to the form. After a send there is nothing to restore (the reset cleared it)
          // and the form dialog hands the focus to its own trigger.
          const target = focusBeforeConfirm.current;
          if (!target) return;
          event.preventDefault();
          target.focus({ preventScroll: true });
        }}
      />
    </>
  );
}
