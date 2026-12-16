"use client";

import { CalendarCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DemoCalendarBooking } from "../types/demoBooking";
import { shortDayLabel } from "../utils/availabilityCalendar";
import type { EditableWindow } from "../utils/availabilityEditor";
import { hourLabel } from "../utils/demoBookingLabels";
import { openHoursOf, reservedDemosWords } from "../utils/demoCalendar";

const CHIP = "rounded-md border px-2 py-1 text-xs tabular-nums";

/**
 * The hours of ONE day as the windows being written give them, telling apart the ones already booked: a free hour is plain, a booked one
 * says who has it, and a booked one that the windows leave out is flagged (it stays booked: only the hours are narrowed).
 */
function DayHours({ draft, bookings }: { draft: readonly EditableWindow[]; bookings: readonly DemoCalendarBooking[] }) {
  const open = openHoursOf(draft);
  const booked = new Map(bookings.map((booking) => [booking.startHour, booking]));
  const hours = Array.from(new Set([...Array.from(open), ...Array.from(booked.keys())])).sort((a, b) => a - b);

  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Horas del día">
      {hours.map((hour) => {
        const booking = booked.get(hour);
        const outside = booking !== undefined && !open.has(hour);
        return (
          <li
            key={hour}
            title={booking ? `${booking.name}${outside ? ": fuera de tus horas, sigue agendada" : ""}` : undefined}
            className={cn(
              CHIP,
              !booking && "border-zinc-300 text-zinc-600 dark:border-white/20 dark:text-zinc-300",
              booking && !outside && "border-sky-500/50 bg-sky-500/15 font-medium text-sky-800 dark:text-sky-200",
              outside && "border-dashed border-amber-500 bg-amber-500/10 font-medium text-amber-800 dark:text-amber-300"
            )}
          >
            {hourLabel(hour)}
            {booking ? ` · ${booking.name}` : ""}
          </li>
        );
      })}
    </ul>
  );
}

/** The demos of several marked days: one line each, the day and the hour first. */
function MarkedDemos({ draft, bookings }: { draft: readonly EditableWindow[]; bookings: readonly DemoCalendarBooking[] }) {
  const open = openHoursOf(draft);
  return (
    <ul className="space-y-1 text-sm text-zinc-700 dark:text-zinc-300">
      {bookings.map((booking) => (
        <li key={booking.id} className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium tabular-nums">
            {shortDayLabel(booking.date).slice(0, 5)} · {hourLabel(booking.startHour)}
          </span>
          <span>{booking.name}</span>
          {!open.has(booking.startHour) && <span className="text-xs text-amber-700 dark:text-amber-400">fuera de tus horas</span>}
        </li>
      ))}
    </ul>
  );
}

interface BookedHoursProps {
  /** How many days are marked: one shows its hours hour by hour, several list their demos. */
  days: number;
  /** The windows being written for the marked days. */
  draft: readonly EditableWindow[];
  /** The demos of the marked days. */
  bookings: readonly DemoCalendarBooking[];
}

/**
 * The demos already booked on the marked days, next to the hours being written: so it is plain which hours are taken, and which ones the
 * windows would leave out. Saving never touches a demo. Nothing is drawn when the marked days have none.
 */
export function BookedHours({ days, draft, bookings }: BookedHoursProps) {
  if (bookings.length === 0) return null;
  const outside = bookings.filter((booking) => !openHoursOf(draft).has(booking.startHour)).length;

  return (
    <div className="space-y-2 rounded-md border border-sky-500/30 bg-sky-500/5 p-3">
      <p className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-white">
        <CalendarCheck className="h-4 w-4 text-sky-600 dark:text-sky-300" aria-hidden="true" />
        {days === 1 ? `Ya hay ${reservedDemosWords(bookings.length)}` : `${reservedDemosWords(bookings.length)} en estos días`}
      </p>
      {days === 1 ? <DayHours draft={draft} bookings={bookings} /> : <MarkedDemos draft={draft} bookings={bookings} />}
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        {outside > 0
          ? `${outside === 1 ? "Una demo queda" : `${outside} demos quedan`} fuera de las franjas: ${outside === 1 ? "sigue agendada" : "siguen agendadas"} igual, esta acción no las toca.`
          : "Guardar no toca las demos ya agendadas: una hora reservada sigue agendada aunque la dejes fuera de las franjas."}
      </p>
    </div>
  );
}
