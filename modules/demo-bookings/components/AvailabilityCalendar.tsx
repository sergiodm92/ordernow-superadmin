"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  WEEKDAY_HEADS,
  buildMonthGrid,
  hoursSummary,
  isSelectable,
  longDayLabel,
  monthTitle,
  selectableDatesInMonth,
} from "../utils/availabilityCalendar";
import type { EditableWindow } from "../utils/availabilityEditor";
import { reservedWords } from "../utils/demoCalendar";
import type { DemoCalendarBooking } from "../types/demoBooking";

interface AvailabilityCalendarProps {
  month: string;
  today: string;
  maxDate: string;
  byDate: Record<string, EditableWindow[]>;
  /** The demos already booked, by day: a day with some says how many. */
  bookingsByDate: Record<string, DemoCalendarBooking[]>;
  selected: ReadonlySet<string>;
  canGoBack: boolean;
  canGoForward: boolean;
  onMonthChange: (delta: number) => void;
  onToggleDay: (date: string) => void;
  /** Marks (or unmarks) a group of days: every day of the month, or every Monday of it. */
  onToggleMany: (dates: string[]) => void;
}

const HEAD_CLASS =
  "flex h-8 items-center justify-center rounded-md text-xs font-semibold uppercase tracking-wide text-zinc-500 transition-colors duration-150 hover:bg-brand/10 hover:text-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:text-zinc-400 dark:hover:text-brand-lighter";

/**
 * One month of the calendar, Monday first. A day that can be opened is a button that marks it (several can be marked at once);
 * the days that are open show their hours, and the ones with demos already booked say how many (a blue mark). The head of each weekday marks that weekday for the whole month, and "Todo el mes" marks the
 * month: opening hours for half a year day by day would be tedious. Days before today and after the last one the backend takes are off.
 */
export function AvailabilityCalendar({
  month,
  today,
  maxDate,
  byDate,
  bookingsByDate,
  selected,
  canGoBack,
  canGoForward,
  onMonthChange,
  onToggleDay,
  onToggleMany,
}: AvailabilityCalendarProps) {
  // The weeks that are over (all their days are before today) are left out: they only take room
  const weeks = buildMonthGrid(month).filter((week) => week.some((cell) => cell.date !== null && cell.date >= today));
  const title = monthTitle(month);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="icon" aria-label="Mes anterior" disabled={!canGoBack} onClick={() => onMonthChange(-1)}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <h3 aria-live="polite" className="text-base font-semibold text-zinc-900 dark:text-white">
            {title}
          </h3>
          <Button type="button" variant="ghost" size="sm" onClick={() => onToggleMany(selectableDatesInMonth(month, today, maxDate))}>
            Todo el mes
          </Button>
        </div>
        <Button type="button" variant="outline" size="icon" aria-label="Mes siguiente" disabled={!canGoForward} onClick={() => onMonthChange(1)}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div role="grid" aria-label={`Calendario de ${title}`} className="grid grid-cols-7 gap-1">
        {WEEKDAY_HEADS.map(({ weekday, short, label }) => (
          <button
            key={weekday}
            type="button"
            className={HEAD_CLASS}
            aria-label={`Elegir todos los ${label} de ${title}`}
            title={`Elegir todos los ${label}`}
            onClick={() => onToggleMany(selectableDatesInMonth(month, today, maxDate, weekday))}
          >
            {short}
          </button>
        ))}
        {weeks.flat().map((cell, index) => {
          if (cell.date === null) return <div key={`empty-${index}`} aria-hidden="true" />;
          const { date, day } = cell;
          const windows = byDate[date] ?? [];
          const open = windows.length > 0;
          const reserved = bookingsByDate[date]?.length ?? 0;
          const isSelected = selected.has(date);
          const selectable = isSelectable(date, today, maxDate);
          const summary = hoursSummary(windows);
          return (
            <button
              key={date}
              type="button"
              disabled={!selectable}
              aria-pressed={isSelected}
              aria-label={`${longDayLabel(date)}${open ? `: ${summary}` : ": sin demos"}${reserved > 0 ? `, ${reservedWords(reserved)}` : ""}`}
              onClick={() => onToggleDay(date)}
              className={cn(
                "relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-lg border text-sm transition-[background-color,border-color,box-shadow] duration-150 ease-out-custom focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:h-16",
                !selectable && "cursor-not-allowed border-transparent text-zinc-400 opacity-40 dark:text-zinc-600",
                selectable && !open && "border-zinc-200 text-zinc-800 hover:border-brand/50 dark:border-white/10 dark:text-zinc-200",
                selectable && open && "border-brand/40 bg-brand/10 text-zinc-900 hover:border-brand dark:text-white",
                isSelected && "border-brand bg-brand/25 ring-2 ring-brand dark:bg-brand/30"
              )}
            >
              {reserved > 0 && (
                <span
                  aria-hidden="true"
                  title={reservedWords(reserved)}
                  className="absolute right-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-sky-500 px-1 text-[9px] font-semibold leading-none text-white sm:right-1 sm:top-1 sm:h-4 sm:min-w-4 sm:text-[10px]"
                >
                  {reserved}
                </span>
              )}
              <span className={cn("font-medium leading-none", date === today && "underline decoration-brand decoration-2 underline-offset-2")}>{day}</span>
              {open && (
                <>
                  <span className="hidden text-[11px] font-medium leading-none text-brand-dark dark:text-brand-lighter sm:block">{summary}</span>
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand sm:hidden" />
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
