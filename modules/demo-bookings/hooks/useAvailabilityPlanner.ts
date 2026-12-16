import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { DemoAvailability } from "../types/demoBooking";
import { availabilityTotals, commonWindows, groupByDate } from "../utils/availabilityCalendar";
import { sortedWindows, type EditableWindow } from "../utils/availabilityEditor";
import { groupBookingsByDate } from "../utils/demoCalendar";
import { useCalendarMonth } from "./useCalendarMonth";
import { useSetDemoAvailability } from "./useDemoBookings";

/**
 * The state of the calendar of the availability: the month on screen, the days the team marked and the hours it is writing for them.
 * Nothing is saved until "Aplicar": what the calendar shows is always what the backend has. Marking a day loads the hours those days
 * share into the editor (or nothing when they differ), so what is written afterwards replaces the hours of every marked day. The demos
 * already booked come along (`bookingsByDate`, and `bookingsOfMarked` for the marked days): the calendar and the editor mark their hours.
 */
export function useAvailabilityPlanner(availability: DemoAvailability) {
  const save = useSetDemoAvailability();
  const byDate = useMemo(() => groupByDate(availability.windows), [availability.windows]);
  const totals = useMemo(() => availabilityTotals(byDate), [byDate]);
  const bookingsByDate = useMemo(() => groupBookingsByDate(availability.bookings), [availability.bookings]);
  const { month, canGoBack, canGoForward, goToMonth } = useCalendarMonth(availability.today, availability.maxDate);

  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [draft, setDraft] = useState<EditableWindow[]>([]);

  const dates = useMemo(() => Array.from(selected).sort(), [selected]);
  const common = useMemo(() => commonWindows(byDate, dates), [byDate, dates]);

  const choose = (next: ReadonlySet<string>) => {
    setSelected(next);
    setDraft(commonWindows(byDate, Array.from(next)) ?? []);
  };

  const toggleDay = (date: string) => {
    const next = new Set(selected);
    if (!next.delete(date)) next.add(date);
    choose(next);
  };

  /** Marks all of `list`, or unmarks them when they all are marked already. */
  const toggleMany = (list: readonly string[]) => {
    if (list.length === 0) return;
    const next = new Set(selected);
    const allMarked = list.every((date) => next.has(date));
    for (const date of list) {
      if (allMarked) next.delete(date);
      else next.add(date);
    }
    choose(next);
  };

  const clearSelection = () => choose(new Set());

  const bookingsOfMarked = useMemo(() => dates.flatMap((date) => bookingsByDate[date] ?? []), [dates, bookingsByDate]);

  /** Gives the marked days these windows (none closes them). The marked days stay marked on a failure, to fix and send again. */
  const apply = (windows: readonly EditableWindow[]) => {
    const count = dates.length;
    save.mutate(
      { dates, windows: sortedWindows(windows) },
      {
        onSuccess: () => {
          clearSelection();
          toast.success(count === 1 ? "Disponibilidad guardada: 1 día" : `Disponibilidad guardada: ${count} días`);
        },
        // The interceptor already said why.
      }
    );
  };

  return {
    byDate,
    bookingsByDate,
    bookingsOfMarked,
    totals,
    month,
    canGoBack,
    canGoForward,
    goToMonth,
    selected,
    dates,
    /** True when the marked days do not all have the same hours. */
    differing: dates.length > 0 && common === null,
    draft,
    setDraft,
    toggleDay,
    toggleMany,
    clearSelection,
    apply,
    isSaving: save.isPending,
  };
}
