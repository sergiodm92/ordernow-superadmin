"use client";

import { StatusPill } from "@/components/common/StatusPill";
import { cn } from "@/lib/utils";
import type { DemoCalendarBooking } from "../types/demoBooking";
import { longDayLabel } from "../utils/availabilityCalendar";
import type { EditableWindow } from "../utils/availabilityEditor";
import { demoStatusLabel, demoStatusTone, hourLabel } from "../utils/demoBookingLabels";
import { argentinaNow, dayAgenda, demosWords, freeHoursOf, freeHoursWords, type AgendaRow } from "../utils/demoCalendar";

const TIME_CLASS = "w-12 shrink-0 pt-0.5 text-sm font-medium tabular-nums text-zinc-500 dark:text-zinc-400";

function BookingRow({ booking, outside, onOpen }: { booking: DemoCalendarBooking; outside: boolean; onOpen: (booking: DemoCalendarBooking) => void }) {
  const detail = [booking.company, booking.phone].filter(Boolean).join(" · ");
  return (
    <li className="flex gap-3">
      <span className={TIME_CLASS}>{hourLabel(booking.startHour)}</span>
      <button
        type="button"
        aria-label={`Ver la demo de ${booking.name} de las ${hourLabel(booking.startHour)}`}
        onClick={() => onOpen(booking)}
        className="flex min-w-0 flex-1 items-start justify-between gap-3 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-left transition-colors duration-150 hover:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-zinc-900 dark:text-white">{booking.name}</span>
          {detail && <span className="block truncate text-xs text-zinc-600 dark:text-zinc-400">{detail}</span>}
          {outside && <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">Fuera de tus horas: sigue agendada.</span>}
        </span>
        <StatusPill tone={demoStatusTone(booking.status)}>{demoStatusLabel(booking.status)}</StatusPill>
      </button>
    </li>
  );
}

function FreeRow({ hour, past }: { hour: number; past: boolean }) {
  return (
    <li className="flex gap-3">
      <span className={TIME_CLASS}>{hourLabel(hour)}</span>
      <span className={cn("flex-1 rounded-lg border border-dashed px-3 py-2 text-sm", past ? "border-zinc-200 text-zinc-400 dark:border-white/10 dark:text-zinc-600" : "border-zinc-300 text-zinc-600 dark:border-white/20 dark:text-zinc-300")}>
        {past ? "Ya pasó" : "Libre"}
      </span>
    </li>
  );
}

function ClosedRow({ fromHour, toHour }: { fromHour: number; toHour: number }) {
  return (
    <li className="flex gap-3 text-xs text-zinc-400 dark:text-zinc-500">
      <span className="w-12 shrink-0" aria-hidden="true" />
      <span>
        {hourLabel(fromHour)} a {hourLabel(toHour)} · sin horario
      </span>
    </li>
  );
}

function renderRow(row: AgendaRow, onOpen: (booking: DemoCalendarBooking) => void) {
  if (row.kind === "booking") return <BookingRow key={`b-${row.booking.id}`} booking={row.booking} outside={row.outside} onOpen={onOpen} />;
  if (row.kind === "free") return <FreeRow key={`f-${row.hour}`} hour={row.hour} past={row.past} />;
  return <ClosedRow key={`c-${row.fromHour}`} fromHour={row.fromHour} toHour={row.toHour} />;
}

interface DemoDayAgendaProps {
  date: string;
  windows: readonly EditableWindow[];
  bookings: readonly DemoCalendarBooking[];
  onOpenBooking: (booking: DemoCalendarBooking) => void;
}

/** One day hour by hour: each demo where it is (open it to see who and what they want), the free hours the team gives and the ones nobody does. */
export function DemoDayAgenda({ date, windows, bookings, onOpenBooking }: DemoDayAgendaProps) {
  const rows = dayAgenda(date, windows, bookings, argentinaNow());
  const free = freeHoursOf(rows);
  const label = longDayLabel(date);
  const title = label.charAt(0).toUpperCase() + label.slice(1);

  return (
    <section aria-label={`Horas del ${label}`} className="space-y-4 rounded-lg border border-brand/30 bg-brand/5 p-4">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-white">{title}</h3>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{rows.length === 0 ? "Sin horas abiertas" : `${demosWords(bookings.length)} · ${freeHoursWords(free)}`} · hora de Argentina</p>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Este día está cerrado: nadie puede agendar una demo. Ábrelo en la pestaña «Disponibilidad».</p>
      ) : (
        <ul className="space-y-2">{rows.map((row) => renderRow(row, onOpenBooking))}</ul>
      )}
    </section>
  );
}
