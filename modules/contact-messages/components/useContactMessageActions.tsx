"use client";

import { useState, type ReactNode } from "react";
import { Archive, Eye, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { RowActionButton } from "@/components/common/DataTable";
import { useDeleteContactMessage, useUpdateContactMessageStatus } from "../hooks/useContactMessages";
import type { ContactMessage } from "../types/contactMessage";
import { ContactMessageDialog } from "./ContactMessageDialog";

export interface ContactMessageActions {
  /** Opens a message in full (the click of a row). */
  open: (message: ContactMessage) => void;
  /** The buttons of one row: read it, archive it (when it is not archived) and delete it. */
  renderActions: (message: ContactMessage) => ReactNode;
  /** The dialogs the buttons open. Render them once, next to the table. */
  dialogs: ReactNode;
}

/** The row actions of the messages table and the dialogs behind them. What each dialog was opened with is kept while it fades out. */
export const useContactMessageActions = (): ContactMessageActions => {
  const [detailTarget, setDetailTarget] = useState<ContactMessage | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ContactMessage | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const update = useUpdateContactMessageStatus();
  const remove = useDeleteContactMessage();

  const open = (message: ContactMessage) => {
    setDetailTarget(message);
    setDetailOpen(true);
  };

  const askDelete = (message: ContactMessage) => {
    setDeleteTarget(message);
    setDeleteOpen(true);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    remove.mutate(deleteTarget.id, {
      onSuccess: () => {
        toast.success("Mensaje eliminado");
        setDeleteOpen(false);
        setDetailOpen(false);
      },
      // A 404 is another admin who already deleted it: the list refreshed, nothing is left to confirm.
      onError: () => setDeleteOpen(false),
    });
  };

  const renderActions = (message: ContactMessage) => (
    <>
      <RowActionButton label={`Ver el mensaje de ${message.name}`} icon={Eye} onClick={() => open(message)} />
      {message.status !== "ARCHIVED" && (
        <RowActionButton
          label={`Archivar el mensaje de ${message.name}`}
          icon={Archive}
          disabled={update.isPending}
          onClick={() => update.mutate({ id: message.id, status: "ARCHIVED" }, { onSuccess: () => toast.success("Mensaje archivado") })}
        />
      )}
      <RowActionButton label={`Eliminar el mensaje de ${message.name}`} icon={Trash2} tone="danger" onClick={() => askDelete(message)} />
    </>
  );

  const dialogs = (
    <>
      <ContactMessageDialog message={detailTarget} open={detailOpen} onOpenChange={setDetailOpen} onRequestDelete={askDelete} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar el mensaje"
        description={deleteTarget ? `Vas a eliminar el mensaje «${deleteTarget.subject}» de ${deleteTarget.name}.` : ""}
        confirmLabel="Eliminar"
        destructive
        isLoading={remove.isPending}
        onConfirm={confirmDelete}
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          No se puede deshacer. Si solo quieres sacarlo de la bandeja, archívalo: queda guardado y se puede volver a ver.
        </p>
      </ConfirmDialog>
    </>
  );

  return { open, renderActions, dialogs };
};
