"use client";

import type { LucideIcon } from "lucide-react";
import { FormField } from "@/components/common/FormField";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

export interface RoleCardOption<T extends string> {
  value: T;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Why the role cannot be picked right now. The card is disabled and says so under its description. */
  disabledReason?: string;
}

interface RoleOptionCardsProps<T extends string> {
  /** Prefix of the ids that tie each card to its label and help text. */
  idPrefix: string;
  /** The role marked as chosen, or null when none is. */
  value: T | null;
  onValueChange: (value: T) => void;
  options: readonly RoleCardOption<T>[];
  /** Disables every card (e.g. while saving). */
  disabled?: boolean;
}

/**
 * "Nuevo rol": one radio card per role, the look both role dialogs (staff and owner) share. The cards
 * are radios of one group: arrow keys move and select, and Tab enters the group once.
 */
export function RoleOptionCards<T extends string>({
  idPrefix,
  value,
  onValueChange,
  options,
  disabled,
}: RoleOptionCardsProps<T>) {
  const groupLabelId = `${idPrefix}-label`;

  return (
    <FormField label="Nuevo rol" labelId={groupLabelId}>
      <RadioGroup
        value={value ?? ""}
        onValueChange={(next) => onValueChange(next as T)}
        disabled={disabled}
        aria-labelledby={groupLabelId}
      >
        {options.map(({ value: optionValue, label, description, icon: Icon, disabledReason }) => {
          const isSelected = value === optionValue;
          const labelId = `${idPrefix}-${optionValue}-label`;
          const helpId = `${idPrefix}-${optionValue}-help`;
          const reasonId = `${idPrefix}-${optionValue}-reason`;
          return (
            <RadioGroupItem
              key={optionValue}
              value={optionValue}
              disabled={Boolean(disabledReason)}
              aria-labelledby={labelId}
              aria-describedby={disabledReason ? `${helpId} ${reasonId}` : helpId}
              className={cn(
                "flex w-full items-start gap-3 rounded-xl border p-3 transition-colors",
                disabledReason
                  ? // The card is dimmed piece by piece (below) so the reason keeps its full contrast.
                    "border-zinc-200 bg-zinc-50 disabled:opacity-100 dark:border-white/10 dark:bg-white/[0.03]"
                  : isSelected
                    ? "border-brand bg-brand/10"
                    : "border-zinc-200 hover:bg-zinc-50 dark:border-white/10 dark:hover:bg-white/5"
              )}
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  isSelected
                    ? "bg-brand/15 text-brand-dark dark:text-brand-lighter"
                    : "bg-zinc-100 text-zinc-500 dark:bg-white/5 dark:text-zinc-400",
                  disabledReason && "opacity-60"
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className={cn("block space-y-0.5", disabledReason && "opacity-70")}>
                  <span id={labelId} className="block text-sm font-medium text-zinc-900 dark:text-white">
                    {label}
                  </span>
                  <span id={helpId} className="block text-xs text-zinc-600 dark:text-zinc-400">
                    {description}
                  </span>
                </span>
                {disabledReason && (
                  <span id={reasonId} className="block pt-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                    {disabledReason}
                  </span>
                )}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                  isSelected ? "border-brand bg-brand" : "border-zinc-300 dark:border-zinc-600",
                  disabledReason && "opacity-60"
                )}
              >
                {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-brand-foreground" />}
              </span>
            </RadioGroupItem>
          );
        })}
      </RadioGroup>
    </FormField>
  );
}
