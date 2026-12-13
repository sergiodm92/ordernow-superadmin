"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, ArchiveRestore, Eye, EyeOff, Mail, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { StatusPill } from "@/components/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDateTime } from "@/modules/admin/utils/establishmentDetail";
import { useUpdateContactMessageStatus } from "../hooks/useContactMessages";
import type { ContactMessage, ContactMessageStatus } from "../types/contactMessage";
import { contactMessageStatusLabel, contactMessageStatusTone, replyHref } from "../utils/contactMessageLabels";

const MUTED = "text-xs text-zinc-500 dark:text-zinc-400";

interface BodyProps {
  message: ContactMessage;
  onClose: () => void;
  onRequestDelete: (message: ContactMessage) => void;
}

/** The message with its actions. It is keyed by the message id, so what it keeps (the last answer of the backend) never leaks to another one. */
function ContactMessageBody({ message, onClose, onRequestDelete }: BodyProps) {
  // The message as the backend has it after a change of status: the list behind refreshes, this copy is what is on screen now.
  const [current, setCurrent] = useState(message);
  const update = useUpdateContactMessageStatus();
  const markedOnOpen = useRef(false);

  const move = (status: ContactMessageStatus, successMessage?: string) =>
    update.mutate(
      { id: current.id, status },
      {
        onSuccess: (updated) => {
          setCurrent(updated);
          if (successMessage) toast.success(successMessage);
        },
      }
    );

  // Opening a new message reads it, as in any inbox; "Marcar como no leído" undoes it.
  useEffect(() => {
    if (markedOnOpen.current || message.status !== "NEW") return;
    markedOnOpen.current = true;
    update.mutate({ id: message.id, status: "READ" }, { onSuccess: (updated) => setCurrent(updated) });
    // Once per opened message: the mutation object changes on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message.id, message.status]);

  const busy = update.isPending;

  return (
    <>
      <DialogHeader className="pr-6">
        <DialogTitle className="[overflow-wrap:anywhere]">{current.subject}</DialogTitle>
        <DialogDescription asChild>
          <div className="space-y-1">
            <p className="[overflow-wrap:anywhere]">
              De <span className="font-medium text-zinc-900 dark:text-white">{current.name}</span> ·{" "}
              <a
                href={`mailto:${current.email}`}
                className="rounded-sm underline underline-offset-2 hover:text-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:hover:text-brand-lighter"
              >
                <BreakableEmail email={current.email} />
              </a>
            </p>
            <p className={MUTED}>
              Recibido el {formatDateTime(current.createdAt)}
              {current.ipAddress ? ` · desde ${current.ipAddress}` : ""}
            </p>
          </div>
        </DialogDescription>
      </DialogHeader>

      <div className="flex items-center gap-2">
        <StatusPill tone={contactMessageStatusTone(current.status)}>{contactMessageStatusLabel(current.status)}</StatusPill>
        {current.statusChangedAt && <span className={MUTED}>desde el {formatDateTime(current.statusChangedAt)}</span>}
      </div>

      <div
        className="max-h-[45dvh] overflow-y-auto whitespace-pre-wrap rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-800 [overflow-wrap:anywhere] dark:border-zinc-700/50 dark:bg-zinc-900 dark:text-zinc-200"
        data-testid="contact-message-body"
      >
        {current.message}
      </div>

      <DialogFooter className="gap-2 sm:justify-between">
        <Button type="button" variant="ghost" className="text-red-600 hover:text-red-700 dark:text-red-400" onClick={() => onRequestDelete(current)} disabled={busy}>
          <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
          Eliminar
        </Button>
        <div className="flex flex-wrap justify-end gap-2">
          {current.status === "ARCHIVED" ? (
            <Button type="button" variant="outline" onClick={() => move("READ", "Mensaje desarchivado")} disabled={busy}>
              <ArchiveRestore className="mr-2 h-4 w-4" aria-hidden="true" />
              Desarchivar
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={() => move("ARCHIVED", "Mensaje archivado")} disabled={busy}>
              <Archive className="mr-2 h-4 w-4" aria-hidden="true" />
              Archivar
            </Button>
          )}
          {current.status === "NEW" ? (
            <Button type="button" variant="outline" onClick={() => move("READ")} disabled={busy}>
              <Eye className="mr-2 h-4 w-4" aria-hidden="true" />
              Marcar como leído
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={() => move("NEW")} disabled={busy}>
              <EyeOff className="mr-2 h-4 w-4" aria-hidden="true" />
              Marcar como no leído
            </Button>
          )}
          <Button type="button" asChild onClick={onClose}>
            <a href={replyHref(current)}>
              <Mail className="mr-2 h-4 w-4" aria-hidden="true" />
              Responder
            </a>
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

interface ContactMessageDialogProps {
  /** The message to show. Kept while the dialog fades out. */
  message: ContactMessage | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Asks to delete it: the confirmation belongs to whoever owns the list. */
  onRequestDelete: (message: ContactMessage) => void;
}

/** One message in full (the table only shows its first line), with the actions on it: reply, read, archive, delete. */
export function ContactMessageDialog({ message, open, onOpenChange, onRequestDelete }: ContactMessageDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {message && <ContactMessageBody key={message.id} message={message} onClose={() => onOpenChange(false)} onRequestDelete={onRequestDelete} />}
      </DialogContent>
    </Dialog>
  );
}
