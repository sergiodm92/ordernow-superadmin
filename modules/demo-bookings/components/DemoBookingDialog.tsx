"use client";

import { useState, type ReactNode } from "react";
import { CalendarX, Check, Mail, MessageCircle, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { StatusPill } from "@/components/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDateTime } from "@/modules/admin/utils/establishmentDetail";
import { useUpdateDemoBookingStatus } from "../hooks/useDemoBookings";
import type { DemoBooking, DemoBookingStatus } from "../types/demoBooking";
import { confirmationHref, demoStatusLabel, demoStatusTone, formatDemoWhen, whatsappHref } from "../utils/demoBookingLabels";

const MUTED = "text-xs text-zinc-500 dark:text-zinc-400";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[8rem_1fr] sm:gap-3">
      <dt className={MUTED}>{label}</dt>
      <dd className="text-sm text-zinc-900 [overflow-wrap:anywhere] dark:text-zinc-100">{children}</dd>
    </div>
  );
}

interface BodyProps {
  booking: DemoBooking;
  onRequestDelete: (booking: DemoBooking) => void;
  onRequestCancel: (booking: DemoBooking) => void;
}

/** The demo with its actions. It is keyed by the id, so what it keeps (the last answer of the backend) never leaks to another one. */
function DemoBookingBody({ booking, onRequestDelete, onRequestCancel }: BodyProps) {
  // The demo as the backend has it after a change of status: the list behind refreshes, this copy is what is on screen now.
  const [current, setCurrent] = useState(booking);
  const update = useUpdateDemoBookingStatus();

  const move = (status: DemoBookingStatus, successMessage: string) =>
    update.mutate(
      { id: current.id, status },
      {
        onSuccess: (updated) => {
          setCurrent(updated);
          toast.success(successMessage);
        },
      }
    );

  const busy = update.isPending;
  const whatsapp = whatsappHref(current.phone);

  return (
    <>
      <DialogHeader className="pr-6">
        <DialogTitle className="[overflow-wrap:anywhere]">Demo con {current.name}</DialogTitle>
        <DialogDescription asChild>
          <div className="space-y-1">
            <p className="text-base font-medium text-zinc-900 dark:text-white">{formatDemoWhen(current.startsAt)}</p>
            <p className={MUTED}>Hora de Argentina · dura 1 hora</p>
          </div>
        </DialogDescription>
      </DialogHeader>

      <div className="flex items-center gap-2">
        <StatusPill tone={demoStatusTone(current.status)}>{demoStatusLabel(current.status)}</StatusPill>
        {current.statusChangedAt && <span className={MUTED}>desde el {formatDateTime(current.statusChangedAt)}</span>}
      </div>

      <dl className="space-y-2.5">
        <Row label="Email">
          <a href={`mailto:${current.email}`} className="rounded-sm underline underline-offset-2 hover:text-brand-dark dark:hover:text-brand-lighter">
            <BreakableEmail email={current.email} />
          </a>
        </Row>
        <Row label="Teléfono">
          {current.phone ? (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <a href={`tel:${current.phone}`} className="underline underline-offset-2 hover:text-brand-dark dark:hover:text-brand-lighter">
                {current.phone}
              </a>
              {whatsapp && (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-green-700 underline underline-offset-2 dark:text-green-400">
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  WhatsApp
                </a>
              )}
            </span>
          ) : (
            "—"
          )}
        </Row>
        <Row label="Negocio">{current.company ?? "—"}</Row>
        <Row label="Qué quiere ver">
          {current.notes ? (
            <span className="block max-h-[30dvh] overflow-y-auto whitespace-pre-wrap rounded-md border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-700/50 dark:bg-zinc-900" data-testid="demo-notes">
              {current.notes}
            </span>
          ) : (
            "—"
          )}
        </Row>
        <Row label="Agendada">
          {formatDateTime(current.createdAt)}
          {current.ipAddress ? <span className={MUTED}> · desde {current.ipAddress}</span> : null}
        </Row>
      </dl>

      <DialogFooter className="gap-2 sm:justify-between">
        <Button type="button" variant="ghost" className="text-red-600 hover:text-red-700 dark:text-red-400" onClick={() => onRequestDelete(current)} disabled={busy}>
          <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
          Eliminar
        </Button>
        <div className="flex flex-wrap justify-end gap-2">
          {current.status === "SCHEDULED" ? (
            <>
              <Button type="button" variant="outline" onClick={() => onRequestCancel(current)} disabled={busy}>
                <CalendarX className="mr-2 h-4 w-4" aria-hidden="true" />
                Cancelar demo
              </Button>
              <Button type="button" variant="outline" onClick={() => move("COMPLETED", "Demo marcada como hecha")} disabled={busy}>
                <Check className="mr-2 h-4 w-4" aria-hidden="true" />
                Marcar como hecha
              </Button>
            </>
          ) : (
            <Button type="button" variant="outline" onClick={() => move("SCHEDULED", "Demo agendada de nuevo")} disabled={busy}>
              <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
              Volver a agendada
            </Button>
          )}
          <Button type="button" asChild>
            <a href={confirmationHref(current)}>
              <Mail className="mr-2 h-4 w-4" aria-hidden="true" />
              Escribirle
            </a>
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

interface DemoBookingDialogProps {
  /** The demo to show. Kept while the dialog fades out. */
  booking: DemoBooking | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ask to delete or cancel it: the confirmations belong to whoever owns the list. */
  onRequestDelete: (booking: DemoBooking) => void;
  onRequestCancel: (booking: DemoBooking) => void;
}

/** One demo in full (the table only shows who and when), with the actions on it: mark it done, cancel it, write to the person, delete it. */
export function DemoBookingDialog({ booking, open, onOpenChange, onRequestDelete, onRequestCancel }: DemoBookingDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        {booking && <DemoBookingBody key={booking.id} booking={booking} onRequestDelete={onRequestDelete} onRequestCancel={onRequestCancel} />}
      </DialogContent>
    </Dialog>
  );
}
