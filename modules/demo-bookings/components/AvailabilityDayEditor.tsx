"use client";

import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineNotice } from "@/components/common/InlineNotice";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { cn } from "@/lib/utils";
import { longDayLabel } from "../utils/availabilityCalendar";
import { dayProblem, nextWindow, slotsOf, slotsOfDay, type EditableWindow } from "../utils/availabilityEditor";
import { hourLabel } from "../utils/demoBookingLabels";
import type { DemoCalendarBooking } from "../types/demoBooking";
import { BookedHours } from "./BookedHours";

const SELECT_CLASS = cn("h-9 rounded-md border px-2 text-sm text-zinc-900 outline-none focus-visible:ring-2 dark:text-zinc-100", FORM_INPUT_CLASS);

const START_HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const END_HOURS = Array.from({ length: 24 }, (_, hour) => hour + 1);

function HourSelect({ label, value, hours, onChange }: { label: string; value: number; hours: number[]; onChange: (hour: number) => void }) {
  return (
    <select aria-label={label} className={SELECT_CLASS} value={value} onChange={(event) => onChange(Number(event.target.value))}>
      {hours.map((hour) => (
        <option key={hour} value={hour}>
          {hourLabel(hour)}
        </option>
      ))}
    </select>
  );
}

interface AvailabilityDayEditorProps {
  dates: string[];
  /** True when the marked days do not all have the same hours today. */
  differing: boolean;
  draft: EditableWindow[];
  /** The demos already booked on the marked days: their hours are told apart from the free ones. */
  bookings: readonly DemoCalendarBooking[];
  maxWindows: number;
  isSaving: boolean;
  onDraftChange: (windows: EditableWindow[]) => void;
  /** Gives the marked days these windows: the draft, or none to close them. */
  onApply: (windows: EditableWindow[]) => void;
  onClear: () => void;
}

/**
 * The hours of the marked days: the windows to write, applied to every marked day at once, and the demos already booked on those days
 * (so the hours that are taken are told apart). Shown only while there are marked days.
 */
export function AvailabilityDayEditor({ dates, differing, draft, bookings, maxWindows, isSaving, onDraftChange, onApply, onClear }: AvailabilityDayEditorProps) {
  const problem = dayProblem(draft);
  const count = dates.length;
  const label = count === 1 ? longDayLabel(dates[0]) : `${count} días elegidos`;
  const title = label.charAt(0).toUpperCase() + label.slice(1);
  const next = nextWindow(draft, maxWindows);

  const change = (index: number, patch: Partial<EditableWindow>) => onDraftChange(draft.map((window, i) => (i === index ? { ...window, ...patch } : window)));

  return (
    <section aria-label="Horas de los días elegidos" className="space-y-4 rounded-lg border border-brand/30 bg-brand/5 p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-white">{title}</h3>
        <Button type="button" variant="ghost" size="sm" onClick={onClear} disabled={isSaving}>
          Quitar elección
        </Button>
      </div>

      {differing && (
        <InlineNotice tone="warning" role="status">
          Los días elegidos tienen horas distintas. Lo que cargues acá reemplaza las horas de todos.
        </InlineNotice>
      )}

      <div className="space-y-2">
        {draft.length === 0 && <p className="text-sm text-zinc-500 dark:text-zinc-400">Sin demos: agrega una franja o cierra {count === 1 ? "el día" : "los días"}.</p>}
        {draft.map((window, index) => (
          <div key={index} className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-zinc-500 dark:text-zinc-400">De</span>
            <HourSelect label="Desde" value={window.startHour} hours={START_HOURS} onChange={(startHour) => change(index, { startHour })} />
            <span className="text-sm text-zinc-500 dark:text-zinc-400">a</span>
            <HourSelect label="Hasta" value={window.endHour} hours={END_HOURS} onChange={(endHour) => change(index, { endHour })} />
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{slotsOf(window) === 1 ? "1 demo" : `${slotsOf(window)} demos`}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Quitar la franja de ${hourLabel(window.startHour)} a ${hourLabel(window.endHour)}`}
              onClick={() => onDraftChange(draft.filter((_, i) => i !== index))}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ))}
        {problem && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {problem}
          </p>
        )}
        <Button type="button" variant="outline" size="sm" disabled={next === null} onClick={() => next && onDraftChange([...draft, next])}>
          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Agregar franja
        </Button>
        {next === null && draft.length >= maxWindows && <p className="text-xs text-zinc-500 dark:text-zinc-400">Como mucho {maxWindows} franjas por día.</p>}
      </div>

      <BookedHours days={count} draft={draft} bookings={bookings} />

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="brand" disabled={problem !== null || draft.length === 0 || isSaving} onClick={() => onApply(draft)}>
          {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {isSaving ? "Guardando..." : count === 1 ? "Guardar este día" : `Aplicar a ${count} días`}
        </Button>
        <Button type="button" variant="outline" disabled={isSaving} onClick={() => onApply([])}>
          {count === 1 ? "Cerrar este día" : "Cerrar estos días"}
        </Button>
        {draft.length > 0 && problem === null && (
          <span className="text-sm text-zinc-500 dark:text-zinc-400">
            {slotsOfDay(draft)} {slotsOfDay(draft) === 1 ? "demo" : "demos"} por día
          </span>
        )}
      </div>
    </section>
  );
}
