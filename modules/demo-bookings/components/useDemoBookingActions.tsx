"use client";

import { useState, type ReactNode } from "react";
import { CalendarX, Check, Eye, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { RowActionButton } from "@/components/common/DataTable";
import { useDeleteDemoBooking, useUpdateDemoBookingStatus } from "../hooks/useDemoBookings";
import type { DemoBooking } from "../types/demoBooking";
import { formatDemoWhen } from "../utils/demoBookingLabels";
import { DemoBookingDialog } from "./DemoBookingDialog";

export interface DemoBookingActions {
  /** Opens a demo in full (the click of a row). */
  open: (booking: DemoBooking) => void;
  /** The buttons of one row: see it, mark it done or cancel it (when it is scheduled) and delete it. */
  renderActions: (booking: DemoBooking) => ReactNode;
  /** The dialogs the buttons open. Render them once, next to the table. */
  dialogs: ReactNode;
}

/** The row actions of the demos table and the dialogs behind them. What each dialog was opened with is kept while it fades out. */
export const useDemoBookingActions = (): DemoBookingActions => {
  const [detailTarget, setDetailTarget] = useState<DemoBooking | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DemoBooking | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<DemoBooking | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const update = useUpdateDemoBookingStatus();
  const remove = useDeleteDemoBooking();

  const open = (booking: DemoBooking) => {
    setDetailTarget(booking);
    setDetailOpen(true);
  };
  const askDelete = (booking: DemoBooking) => {
    setDeleteTarget(booking);
    setDeleteOpen(true);
  };
  const askCancel = (booking: DemoBooking) => {
    setCancelTarget(booking);
    setCancelOpen(true);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    remove.mutate(deleteTarget.id, {
      onSuccess: () => {
        toast.success("Demo eliminada");
        setDeleteOpen(false);
        setDetailOpen(false);
      },
      // A 404 is another admin who already deleted it: the list refreshed, nothing is left to confirm.
      onError: () => setDeleteOpen(false),
    });
  };

  const confirmCancel = () => {
    if (!cancelTarget) return;
    update.mutate(
      { id: cancelTarget.id, status: "CANCELED" },
      {
        onSuccess: () => {
          toast.success("Demo cancelada: la hora quedó libre");
          setCancelOpen(false);
          setDetailOpen(false);
        },
        onError: () => setCancelOpen(false),
      }
    );
  };

  const renderActions = (booking: DemoBooking) => (
    <>
      <RowActionButton label={`Ver la demo de ${booking.name}`} icon={Eye} onClick={() => open(booking)} />
      {booking.status === "SCHEDULED" && (
        <>
          <RowActionButton
            label={`Marcar como hecha la demo de ${booking.name}`}
            icon={Check}
            disabled={update.isPending}
            onClick={() => update.mutate({ id: booking.id, status: "COMPLETED" }, { onSuccess: () => toast.success("Demo marcada como hecha") })}
          />
          <RowActionButton label={`Cancelar la demo de ${booking.name}`} icon={CalendarX} disabled={update.isPending} onClick={() => askCancel(booking)} />
        </>
      )}
      <RowActionButton label={`Eliminar la demo de ${booking.name}`} icon={Trash2} tone="danger" onClick={() => askDelete(booking)} />
    </>
  );

  const dialogs = (
    <>
      <DemoBookingDialog booking={detailTarget} open={detailOpen} onOpenChange={setDetailOpen} onRequestDelete={askDelete} onRequestCancel={askCancel} />
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancelar la demo"
        description={cancelTarget ? `Vas a cancelar la demo de ${cancelTarget.name} del ${formatDemoWhen(cancelTarget.startsAt)}.` : ""}
        confirmLabel="Cancelar la demo"
        cancelLabel="Volver"
        isLoading={update.isPending}
        onConfirm={confirmCancel}
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          La hora queda libre para otra persona y quien agendó puede volver a pedir una. Avísale por mail: la demo no se le avisa sola.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar la demo"
        description={deleteTarget ? `Vas a eliminar la demo de ${deleteTarget.name} del ${formatDemoWhen(deleteTarget.startsAt)}.` : ""}
        confirmLabel="Eliminar"
        destructive
        isLoading={remove.isPending}
        onConfirm={confirmDelete}
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          No se puede deshacer. Si solo no se va a hacer, cancélala: queda guardada, la hora se libera y se puede volver a ver.
        </p>
      </ConfirmDialog>
    </>
  );

  return { open, renderActions, dialogs };
};
