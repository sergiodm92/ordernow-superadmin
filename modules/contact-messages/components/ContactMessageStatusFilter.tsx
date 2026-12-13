"use client";

import { cn } from "@/lib/utils";
import type { ContactMessagesStatusFilter } from "../types/contactMessage";
import { CONTACT_MESSAGE_STATUS_FILTERS } from "../utils/contactMessageLabels";

interface ContactMessageStatusFilterProps {
  value: ContactMessagesStatusFilter;
  onChange: (status: ContactMessagesStatusFilter) => void;
  /** Messages of the whole platform nobody read yet: "Nuevos (N)". */
  newCount: number | undefined;
}

/** "Nuevos (N)" | "Leídos" | "Archivados" | "Todos": a segmented control over the same list, like the receipts' tabs. */
export function ContactMessageStatusFilter({ value, onChange, newCount }: ContactMessageStatusFilterProps) {
  return (
    <div
      role="group"
      aria-label="Filtrar por estado"
      className="inline-flex max-w-full overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-700/50 dark:bg-zinc-900"
    >
      {CONTACT_MESSAGE_STATUS_FILTERS.map((option) => {
        const selected = value === option.value;
        const label = option.value === "NEW" && newCount ? `${option.label} (${newCount})` : option.label;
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
