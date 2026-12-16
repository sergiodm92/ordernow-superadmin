"use client";

import type { ReactNode } from "react";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { StatusPill } from "@/components/common/StatusPill";
import type { DemoBooking } from "../types/demoBooking";
import { demoStatusLabel, demoStatusTone, formatDemoWhen, isPast } from "../utils/demoBookingLabels";

const MUTED = "text-xs text-zinc-500 dark:text-zinc-400";

const COLUMNS: DataTableColumn<DemoBooking>[] = [
  {
    key: "startsAt",
    label: "Fecha y hora",
    className: "whitespace-nowrap",
    render: (booking) => (
      <div className="space-y-0.5">
        <p className="font-semibold text-zinc-900 dark:text-white">{formatDemoWhen(booking.startsAt)}</p>
        {booking.status === "SCHEDULED" && isPast(booking) && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Ya empezó: márcala como hecha o cancélala</p>}
      </div>
    ),
  },
  {
    key: "person",
    label: "Quién",
    render: (booking) => (
      <div className="space-y-0.5">
        <p className="font-medium text-zinc-900 dark:text-white">{booking.name}</p>
        <p className={MUTED}>
          <BreakableEmail email={booking.email} />
        </p>
      </div>
    ),
  },
  {
    key: "company",
    label: "Negocio",
    render: (booking) => (
      <div className="max-w-[16rem] space-y-0.5">
        <p className="line-clamp-1 [overflow-wrap:anywhere]">{booking.company ?? "—"}</p>
        {booking.phone && <p className={MUTED}>{booking.phone}</p>}
      </div>
    ),
  },
  {
    key: "status",
    label: "Estado",
    render: (booking) => <StatusPill tone={demoStatusTone(booking.status)}>{demoStatusLabel(booking.status)}</StatusPill>,
  },
];

interface DemoBookingsTableProps {
  bookings: DemoBooking[];
  isLoading?: boolean;
  emptyState: ReactNode;
  /** Opens a demo (a click or Enter on its row). */
  onOpen: (booking: DemoBooking) => void;
  /** The buttons of a row (see `useDemoBookingActions`). */
  actions: (booking: DemoBooking) => ReactNode;
}

/** The demos in the order the server gives them (the next one first in "Próximas"): the list is never sorted here. */
export const DemoBookingsTable = ({ bookings, isLoading, emptyState, onOpen, actions }: DemoBookingsTableProps) => (
  <DataTable
    data={bookings}
    columns={COLUMNS}
    rowKey={(booking) => booking.id}
    isLoading={isLoading}
    emptyState={emptyState}
    onRowClick={onOpen}
    rowLabel={(booking) => `Ver la demo de ${booking.name}: ${formatDemoWhen(booking.startsAt)}`}
    actions={actions}
  />
);
