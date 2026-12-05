"use client";

import { cn } from "@/lib/utils";
import type { PaymentClaimsStatusFilter } from "../utils/billingFilters";
import { PAYMENT_CLAIMS_STATUS_FILTERS } from "../utils/billingLabels";

interface PaymentClaimStatusFilterProps {
  value: PaymentClaimsStatusFilter;
  onChange: (status: PaymentClaimsStatusFilter) => void;
  /** Receipts of the whole platform waiting for a review: "Pendientes (N)". */
  pendingCount: number | undefined;
}

/** "Pendientes (N)" | "Confirmados" | "Rechazados" | "Todos": a segmented control over the same list, like the chat's inbox tabs. */
export function PaymentClaimStatusFilter({ value, onChange, pendingCount }: PaymentClaimStatusFilterProps) {
  return (
    <div
      role="group"
      aria-label="Filtrar por estado"
      className="inline-flex max-w-full overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-700/50 dark:bg-zinc-900"
    >
      {PAYMENT_CLAIMS_STATUS_FILTERS.map((option) => {
        const selected = value === option.value;
        const label = option.value === "PENDING" && pendingCount ? `${option.label} (${pendingCount})` : option.label;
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
