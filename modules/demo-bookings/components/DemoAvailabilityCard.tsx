"use client";

import { useState } from "react";
import { CalendarClock, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { cn } from "@/lib/utils";
import { useDemoAvailability, useSetDemoAvailability } from "../hooks/useDemoBookings";
import {
  MAX_WINDOWS,
  countWindows,
  dayProblem,
  nextWindow,
  sameWeek,
  slotsOf,
  toWeekEditor,
  toWindows,
  weekProblem,
  type EditableWindow,
  type WeekEditor,
} from "../utils/availabilityEditor";
import { WEEKDAYS, hourLabel } from "../utils/demoBookingLabels";

const SELECT_CLASS = cn("h-9 rounded-md border px-2 text-sm text-zinc-900 outline-none focus-visible:ring-2 dark:text-zinc-100", FORM_INPUT_CLASS);

const dayLabelOf = (weekday: number): string => WEEKDAYS.find((day) => day.weekday === weekday)?.label ?? String(weekday);

const START_HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const END_HOURS = Array.from({ length: 24 }, (_, hour) => hour + 1);

interface HourSelectProps {
  label: string;
  value: number;
  hours: number[];
  onChange: (hour: number) => void;
}

function HourSelect({ label, value, hours, onChange }: HourSelectProps) {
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

/** The editor, with what the backend saved. It mounts once that is read, so it never overwrites what is being typed. */
function DemoAvailabilityForm({ saved }: { saved: WeekEditor }) {
  const save = useSetDemoAvailability();
  const [week, setWeek] = useState<WeekEditor>(saved);
  const [base, setBase] = useState<WeekEditor>(saved);

  const problem = weekProblem(week, dayLabelOf);
  const dirty = !sameWeek(week, base);
  const total = countWindows(week);

  const change = (weekday: number, index: number, next: Partial<EditableWindow>) =>
    setWeek((current) => ({ ...current, [weekday]: current[weekday].map((window, i) => (i === index ? { ...window, ...next } : window)) }));
  const remove = (weekday: number, index: number) => setWeek((current) => ({ ...current, [weekday]: current[weekday].filter((_, i) => i !== index) }));
  const add = (weekday: number) =>
    setWeek((current) => {
      const next = nextWindow(current[weekday]);
      return next ? { ...current, [weekday]: [...current[weekday], next] } : current;
    });

  const onSave = () => {
    save.mutate(toWindows(week), {
      onSuccess: (availability) => {
        const stored = toWeekEditor(availability.windows);
        setWeek(stored);
        setBase(stored);
        toast.success("Disponibilidad guardada");
      },
      // The interceptor already said why: what was typed stays to fix and send again.
    });
  };

  return (
    <div className="space-y-5">
      {total === 0 && (
        <InlineNotice tone="warning" role="status">
          Sin ninguna franja no se puede agendar ninguna demo. Agrega los días y horas en que puedes atender.
        </InlineNotice>
      )}

      <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-white/10 dark:border-white/10">
        {WEEKDAYS.map(({ weekday, label }) => {
          const windows = week[weekday];
          const issue = dayProblem(windows);
          return (
            <li key={weekday} className="grid gap-3 p-4 sm:grid-cols-[8rem_1fr] sm:items-start">
              <div className="pt-1.5 text-sm font-medium text-zinc-900 dark:text-white">{label}</div>
              <div className="space-y-2">
                {windows.length === 0 && <p className="pt-1.5 text-sm text-zinc-500 dark:text-zinc-400">Sin demos</p>}
                {windows.map((window, index) => (
                  <div key={index} className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-zinc-500 dark:text-zinc-400">De</span>
                    <HourSelect label={`${label}: desde`} value={window.startHour} hours={START_HOURS} onChange={(startHour) => change(weekday, index, { startHour })} />
                    <span className="text-sm text-zinc-500 dark:text-zinc-400">a</span>
                    <HourSelect label={`${label}: hasta`} value={window.endHour} hours={END_HOURS} onChange={(endHour) => change(weekday, index, { endHour })} />
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {slotsOf(window) === 1 ? "1 demo" : `${slotsOf(window)} demos`}
                    </span>
                    <Button type="button" variant="ghost" size="icon" aria-label={`${label}: quitar la franja de ${hourLabel(window.startHour)} a ${hourLabel(window.endHour)}`} onClick={() => remove(weekday, index)}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
                {issue && (
                  <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                    {issue}
                  </p>
                )}
                <Button type="button" variant="outline" size="sm" onClick={() => add(weekday)} disabled={nextWindow(windows) === null || total >= MAX_WINDOWS}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Agregar franja
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {problem && !WEEKDAYS.some(({ weekday }) => dayProblem(week[weekday])) && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {problem}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="brand" onClick={onSave} disabled={!dirty || problem !== null || save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {save.isPending ? "Guardando..." : "Guardar disponibilidad"}
        </Button>
        {dirty && !save.isPending && <span className="text-sm text-zinc-500 dark:text-zinc-400">Tienes cambios sin guardar.</span>}
      </div>
    </div>
  );
}

/**
 * "Disponibilidad": the weekly hours the team gives demos in, in the hours of Argentina. Every hour inside a window is a slot the
 * visitor can pick; a demo blocks its hour. Saving replaces the whole week, and the demos already booked are not touched.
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
          Los días y horas en que atiendes demos, en hora de Argentina. Cada hora dentro de una franja es un turno de 1 hora que la persona puede elegir en la página de demos; cuando alguien lo agenda, esa hora se bloquea. Cambiar esto no toca las demos ya agendadas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div role="status" aria-label="Cargando la disponibilidad" className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : isError || !data ? (
          <ErrorState message="No se pudo cargar la disponibilidad." onRetry={() => refetch()} />
        ) : (
          <DemoAvailabilityForm saved={toWeekEditor(data.windows)} />
        )}
      </CardContent>
    </GlassCard>
  );
}
