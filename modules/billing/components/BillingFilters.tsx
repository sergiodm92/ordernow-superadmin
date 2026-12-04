"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { OwnerPicker } from "@/modules/admin/components/establishments/OwnerPicker";
import { DATE_INPUT_CLASS } from "./formClasses";

/** Same look as the selects of the `FilterBar`: a visible border on a white card, brand focus. */
export const FILTER_FIELD_CLASS =
  "bg-white/80 dark:bg-zinc-800/80 backdrop-blur-sm border-zinc-300 dark:border-zinc-700/50 focus-visible:border-brand focus-visible:ring-brand/40";

/** Filters a list by the owner of the restaurants: searched on the server as the admin types, with a button to drop it. */
export const OwnerFilter = ({ value, onChange }: { value: string; onChange: (ownerId: string) => void }) => (
  <div className="flex w-full items-center gap-1 sm:w-[260px]">
    <OwnerPicker
      value={value}
      placeholder="Todos los dueños"
      aria-label="Filtrar por dueño"
      className={FILTER_FIELD_CLASS}
      onChange={(ownerId) => onChange(ownerId)}
    />
    {value && (
      <Button type="button" variant="ghost" size="sm" className="h-8 w-8 shrink-0 p-0" aria-label="Quitar el filtro de dueño" onClick={() => onChange("")}>
        <X className="h-4 w-4" aria-hidden="true" />
      </Button>
    )}
  </div>
);

interface DateFilterProps {
  /** Visible label and accessible name: "Desde", "Hasta". */
  label: string;
  /** "YYYY-MM-DD", "" when empty. */
  value: string;
  onChange: (value: string) => void;
}

export const DateFilter = ({ label, value, onChange }: DateFilterProps) => (
  <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
    <span>{label}</span>
    <Input type="date" value={value} onChange={(event) => onChange(event.target.value)} className={cn(DATE_INPUT_CLASS, FILTER_FIELD_CLASS, "w-[160px]")} />
  </label>
);
