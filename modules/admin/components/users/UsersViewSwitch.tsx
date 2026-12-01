"use client";

import { Building2, List, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type UsersView = "grouped" | "list";

const VIEWS: { value: UsersView; label: string; icon: LucideIcon }[] = [
  { value: "grouped", label: "Por establecimiento", icon: Building2 },
  { value: "list", label: "Lista", icon: List },
];

interface UsersViewSwitchProps {
  value: UsersView;
  onChange: (view: UsersView) => void;
}

/** "Por establecimiento" | "Lista": a segmented control over the same accounts. Toggle buttons, one pressed. */
export function UsersViewSwitch({ value, onChange }: UsersViewSwitchProps) {
  return (
    <div
      role="group"
      aria-label="Vista de los usuarios"
      className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-700/50 dark:bg-zinc-900"
    >
      {VIEWS.map(({ value: view, label, icon: Icon }) => {
        const selected = value === view;
        return (
          <button
            key={view}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(view)}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background",
              selected
                ? "bg-white text-brand-dark shadow-sm dark:bg-zinc-700 dark:text-brand-lighter"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
