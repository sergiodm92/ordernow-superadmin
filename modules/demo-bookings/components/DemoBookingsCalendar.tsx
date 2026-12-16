"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WEEKDAY_HEADS, buildMonthGrid, hoursSummary, isSelectable, longDayLabel, monthTitle } from "../utils/availabilityCalendar";
import type { EditableWindow } from "../utils/availabilityEditor";
import { demosWords } from "../utils/demoCalendar";
import type { DemoCalendarBooking } from "../types/demoBooking";

interface DemoBookingsCalendarProps {
  month: string;
  today: string;
  maxDate: string;
  /** The windows of each open day: they tint the day and say its hours when nobody booked it. */
  byDate: Record<string, EditableWindow[]>;
  bookingsByDate: Record<string, DemoCalendarBooking[]>;
  selected: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  onMonthChange: (delta: number) => void;
  onSelectDay: (date: string) => void;
}

/**
 * One month with the demos on it, Monday first. Each day says how many demos it has; an open day with none shows its hours, a closed day
 * nothing. Touching a day opens its hours one by one next to the calendar. Days before today have nothing to see (the list has the
 * history) and days after the last one the team can open are off.
 */
export function DemoBookingsCalendar({ month, today, maxDate, byDate, bookingsByDate, selected, canGoBack, canGoForward, onMonthChange, onSelectDay }: DemoBookingsCalendarProps) {
  // The weeks that are over (all their days are before today) are left out: they only take room
  const weeks = buildMonthGrid(month).filter((week) => week.some((cell) => cell.date !== null && cell.date >= today));
  const title = monthTitle(month);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="icon" aria-label="Mes anterior" disabled={!canGoBack} onClick={() => onMonthChange(-1)}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <h3 aria-live="polite" className="text-base font-semibold text-zinc-900 dark:text-white">
          {title}
        </h3>
        <Button type="button" variant="outline" size="icon" aria-label="Mes siguiente" disabled={!canGoForward} onClick={() => onMonthChange(1)}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div role="grid" aria-label={`Demos de ${title}`} className="grid grid-cols-7 gap-1">
        {WEEKDAY_HEADS.map(({ weekday, short, label }) => (
          <div key={weekday} role="columnheader" aria-label={label} className="flex h-8 items-center justify-center text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            {short}
          </div>
        ))}
        {weeks.flat().map((cell, index) => {
          if (cell.date === null) return <div key={`empty-${index}`} aria-hidden="true" />;
          const { date, day } = cell;
          const windows = byDate[date] ?? [];
          const count = bookingsByDate[date]?.length ?? 0;
          const open = windows.length > 0;
          const isSelected = selected === date;
          const inRange = isSelectable(date, today, maxDate);
          const state = count > 0 ? demosWords(count) : open ? "sin demos" : "cerrado";
          return (
            <button
              key={date}
              type="button"
              disabled={!inRange}
              aria-pressed={isSelected}
              aria-label={`${longDayLabel(date)}: ${state}`}
              onClick={() => onSelectDay(date)}
              className={cn(
                "flex h-14 flex-col items-center justify-center gap-0.5 rounded-lg border text-sm transition-[background-color,border-color,box-shadow] duration-150 ease-out-custom focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:h-16",
                !inRange && "cursor-not-allowed border-transparent text-zinc-400 opacity-40 dark:text-zinc-600",
                inRange && !open && count === 0 && "border-zinc-200 text-zinc-500 hover:border-brand/50 dark:border-white/10 dark:text-zinc-400",
                inRange && open && count === 0 && "border-brand/30 bg-brand/5 text-zinc-900 hover:border-brand dark:text-white",
                inRange && count > 0 && "border-sky-500/50 bg-sky-500/10 text-zinc-900 hover:border-sky-500 dark:text-white",
                isSelected && "border-brand ring-2 ring-brand"
              )}
            >
              <span className={cn("font-medium leading-none", date === today && "underline decoration-brand decoration-2 underline-offset-2")}>{day}</span>
              {count > 0 ? (
                <>
                  <span className="hidden text-[11px] font-semibold leading-none text-sky-700 dark:text-sky-300 sm:block">{demosWords(count)}</span>
                  <span aria-hidden="true" className="flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-500 px-1 text-[10px] font-semibold leading-none text-white sm:hidden">
                    {count}
                  </span>
                </>
              ) : (
                open && <span className="hidden text-[11px] leading-none text-brand-dark/80 dark:text-brand-lighter/80 sm:block">{hoursSummary(windows)}</span>
              )}
            </button>
          );
        })}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400" aria-label="Referencias del calendario">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 w-3 rounded border border-sky-500/50 bg-sky-500/10" />
          Con demos
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 w-3 rounded border border-brand/30 bg-brand/5" />
          Abierto, sin demos
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 w-3 rounded border border-zinc-200 dark:border-white/10" />
          Cerrado
        </li>
      </ul>
    </div>
  );
}
