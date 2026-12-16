"use client";

import { cn } from "@/lib/utils";
import type { DemoBookingsStatusFilter } from "../types/demoBooking";
import { DEMO_STATUS_FILTERS } from "../utils/demoBookingLabels";

interface DemoStatusFilterProps {
  value: DemoBookingsStatusFilter;
  onChange: (status: DemoBookingsStatusFilter) => void;
  /** Demos still to give: "Próximas (N)". */
  upcomingCount: number | undefined;
}

/** "Próximas (N)" | "Hechas" | "Canceladas" | "Todas": a segmented control over the same list. */
export function DemoStatusFilter({ value, onChange, upcomingCount }: DemoStatusFilterProps) {
  return (
    <div
      role="group"
      aria-label="Filtrar por estado"
      className="inline-flex max-w-full overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-700/50 dark:bg-zinc-900"
    >
      {DEMO_STATUS_FILTERS.map((option) => {
        const selected = value === option.value;
        const label = option.value === "SCHEDULED" && upcomingCount ? `${option.label} (${upcomingCount})` : option.label;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background",
              selected
                ? "bg-white text-brand-dark shadow-sm dark:bg-zinc-700 dark:text-brand-lighter"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
