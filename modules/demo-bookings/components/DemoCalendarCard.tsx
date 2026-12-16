"use client";

import { useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { useCalendarMonth } from "../hooks/useCalendarMonth";
import { useDemoAvailability } from "../hooks/useDemoBookings";
import type { DemoAvailability } from "../types/demoBooking";
import { groupByDate } from "../utils/availabilityCalendar";
import { demosWords, groupBookingsByDate } from "../utils/demoCalendar";
import { DemoBookingsCalendar } from "./DemoBookingsCalendar";
import { DemoDayAgenda } from "./DemoDayAgenda";
import { useDemoBookingActions } from "./useDemoBookingActions";

/** The calendar and the day beside it. It opens on the next day that has a demo, so what is coming is the first thing seen. */
function DemoCalendarView({ availability }: { availability: DemoAvailability }) {
  const byDate = useMemo(() => groupByDate(availability.windows), [availability.windows]);
  const bookingsByDate = useMemo(() => groupBookingsByDate(availability.bookings), [availability.bookings]);
  const nextDay = useMemo(() => Object.keys(bookingsByDate).sort().find((date) => date >= availability.today) ?? null, [bookingsByDate, availability.today]);

  const [selected, setSelected] = useState<string | null>(nextDay);
  const calendar = useCalendarMonth(availability.today, availability.maxDate, nextDay ?? availability.today);
  const actions = useDemoBookingActions();

  const total = availability.bookings.length;
  const daysWithDemos = Object.keys(bookingsByDate).length;

  return (
    <div className="space-y-5">
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        {total === 0 ? "Todavía no hay demos agendadas." : `${demosWords(total)} agendadas en ${daysWithDemos === 1 ? "1 día" : `${daysWithDemos} días`}.`}
      </p>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start">
        <DemoBookingsCalendar
          month={calendar.month}
          today={availability.today}
          maxDate={availability.maxDate}
          byDate={byDate}
          bookingsByDate={bookingsByDate}
          selected={selected}
          canGoBack={calendar.canGoBack}
          canGoForward={calendar.canGoForward}
          onMonthChange={calendar.goToMonth}
          onSelectDay={(date) => setSelected((current) => (current === date ? null : date))}
        />

        {selected !== null ? (
          <DemoDayAgenda date={selected} windows={byDate[selected] ?? []} bookings={bookingsByDate[selected] ?? []} onOpenBooking={actions.open} />
        ) : (
          <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-white/15 dark:text-zinc-400">
            Toca un día del calendario para ver sus horas una por una: quién agendó cada demo y qué horas siguen libres.
          </p>
        )}
      </div>
      {actions.dialogs}
    </div>
  );
}

/**
 * "Calendario": the demos on a calendar, up to six months ahead. A day says how many demos it has and, opened, shows its hours one by one
 * (each demo with who booked it, and the free hours the team gives). It reads the same data as «Disponibilidad», which marks these same hours.
 */
export function DemoCalendarCard() {
  const { data, isLoading, isError, refetch } = useDemoAvailability();

  return (
    <GlassCard>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-zinc-900 dark:text-white">
          <CalendarDays className="h-5 w-5 text-brand" aria-hidden="true" />
          Calendario de demos
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">
          Las demos agendadas en cada día, en hora de Argentina. Entra a un día para ver hora por hora quién agendó y qué horas siguen libres; las que cancelas vuelven a quedar libres.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div role="status" aria-label="Cargando el calendario" className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : isError || !data ? (
          <ErrorState message="No se pudo cargar el calendario." onRetry={() => refetch()} />
        ) : (
          <DemoCalendarView availability={data} />
        )}
      </CardContent>
    </GlassCard>
  );
}
