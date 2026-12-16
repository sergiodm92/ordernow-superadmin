"use client";

import { CalendarClock } from "lucide-react";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useAvailabilityPlanner } from "../hooks/useAvailabilityPlanner";
import { useDemoAvailability } from "../hooks/useDemoBookings";
import type { DemoAvailability } from "../types/demoBooking";
import { shortDayLabel } from "../utils/availabilityCalendar";
import { reservedWords } from "../utils/demoCalendar";
import { AvailabilityCalendar } from "./AvailabilityCalendar";
import { AvailabilityDayEditor } from "./AvailabilityDayEditor";

/** The calendar and the editor, with what the backend has. It mounts once that is read, so it never overwrites what is being typed. */
function DemoAvailabilityPlanner({ availability }: { availability: DemoAvailability }) {
  const planner = useAvailabilityPlanner(availability);
  const { totals } = planner;

  return (
    <div className="space-y-5">
      {totals.days === 0 && (
        <InlineNotice tone="warning" role="status">
          Sin ningún día abierto no se puede agendar ninguna demo. Marca los días en que puedes atender y carga las horas.
        </InlineNotice>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-500 dark:text-zinc-400">
        <span>
          {totals.days === 1 ? "1 día abierto" : `${totals.days} días abiertos`} · {totals.demos === 1 ? "1 demo posible" : `${totals.demos} demos posibles`}
          {availability.bookings.length > 0 && ` · ${reservedWords(availability.bookings.length)}`}
        </span>
        <span>Puedes abrir días hasta el {shortDayLabel(availability.maxDate)} (6 meses).</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
        <AvailabilityCalendar
          month={planner.month}
          today={availability.today}
          maxDate={availability.maxDate}
          byDate={planner.byDate}
          bookingsByDate={planner.bookingsByDate}
          selected={planner.selected}
          canGoBack={planner.canGoBack}
          canGoForward={planner.canGoForward}
          onMonthChange={planner.goToMonth}
          onToggleDay={planner.toggleDay}
          onToggleMany={planner.toggleMany}
        />

        {planner.dates.length > 0 ? (
          <AvailabilityDayEditor
            dates={planner.dates}
            differing={planner.differing}
            draft={planner.draft}
            bookings={planner.bookingsOfMarked}
            maxWindows={availability.maxWindowsPerDay}
            isSaving={planner.isSaving}
            onDraftChange={planner.setDraft}
            onApply={planner.apply}
            onClear={planner.clearSelection}
          />
        ) : (
          <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-white/15 dark:text-zinc-400">
            Toca los días del calendario que quieras abrir (puedes elegir varios, una columna de la semana o todo el mes) y carga las horas en que atiendes demos.
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * "Disponibilidad": the days the team gives demos on, marked on a calendar up to six months ahead, with the hours of each (in the hours of
 * Argentina). Every hour inside a window is a slot the visitor can pick; a demo blocks its hour. Applying hours changes only the marked
 * days, and the demos already booked are not touched: they are marked on the calendar and in the editor, so it is plain which hours are taken.
 */
export function DemoAvailabilityCard() {
  const { data, isLoading, isError, refetch } = useDemoAvailability();

  return (
    <GlassCard>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-zinc-900 dark:text-white">
          <CalendarClock className="h-5 w-5 text-brand" aria-hidden="true" />
          Disponibilidad para demos
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">
          Marca en el calendario los días en que atiendes demos y las horas de cada uno, en hora de Argentina. Cada hora dentro de una franja es un turno de 1 hora que la persona puede elegir en la página de demos; cuando alguien lo agenda, esa hora se bloquea y aquí se marca como reservada. Cambiar esto no toca las demos ya agendadas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div role="status" aria-label="Cargando la disponibilidad" className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : isError || !data ? (
          <ErrorState message="No se pudo cargar la disponibilidad." onRetry={() => refetch()} />
        ) : (
          <DemoAvailabilityPlanner availability={data} />
        )}
      </CardContent>
    </GlassCard>
  );
}
