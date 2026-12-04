"use client";

import * as React from "react";
import { ChevronsUpDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { OwnerPicker } from "@/modules/admin/components/establishments/OwnerPicker";
import { EstablishmentList, establishmentLabel, useEstablishmentOptions } from "./EstablishmentPicker";

interface EstablishmentMultiSelectProps {
  /** Ids of the chosen restaurants. */
  value: number[];
  onChange: (ids: number[]) => void;
  /** The most that can be chosen (the backend takes 50 per request). */
  max: number;
  disabled?: boolean;
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/**
 * Picks SEVERAL restaurants from the whole platform: a searchable list that stays open while the admin ticks,
 * the chosen ones as chips that can be removed, and a shortcut that adds every restaurant of one owner.
 */
export const EstablishmentMultiSelect = ({ value, onChange, max, disabled, id, ...aria }: EstablishmentMultiSelectProps) => {
  const [open, setOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const { options, isPending, isError, refetch } = useEstablishmentOptions(true);

  const chosen = React.useMemo(() => new Set(value), [value]);
  const atMax = value.length >= max;

  const toggle = (establishmentId: number) => {
    setNotice(null);
    if (chosen.has(establishmentId)) onChange(value.filter((current) => current !== establishmentId));
    else if (!atMax) onChange([...value, establishmentId]);
  };

  const addOwnerEstablishments = (ownerId: string, ownerName: string) => {
    const ids = options.filter((establishment) => establishment.owner?.id === ownerId).map((establishment) => Number(establishment.id));
    if (ids.length === 0) {
      setNotice(`${ownerName} no tiene restaurantes.`);
      return;
    }
    const merged = Array.from(new Set([...value, ...ids]));
    const kept = merged.slice(0, max);
    onChange(kept);
    const added = kept.length - value.length;
    setNotice(
      merged.length > max
        ? `Se agregaron ${added} de los ${ids.length} restaurantes de ${ownerName}: el máximo es ${max} por vez.`
        : added === 0
          ? `Los restaurantes de ${ownerName} ya estaban elegidos.`
          : `Se agregaron ${added} ${added === 1 ? "restaurante" : "restaurantes"} de ${ownerName}.`
    );
  };

  const nameOf = (establishmentId: number): string => {
    const found = options.find((establishment) => Number(establishment.id) === establishmentId);
    return found ? establishmentLabel(found) : `Restaurante #${establishmentId}`;
  };

  return (
    <div className="space-y-2">
      <Popover modal open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn("w-full justify-between", value.length === 0 && "text-muted-foreground")}
            {...aria}
          >
            <span className="truncate">
              {value.length === 0 ? "Elige uno o más restaurantes..." : `${value.length} de ${max} restaurantes elegidos`}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[260px] p-0" align="start" side="bottom" avoidCollisions={false}>
          <EstablishmentList
            options={options}
            isPending={isPending}
            isError={isError}
            onRetry={() => refetch()}
            isSelected={(establishment) => chosen.has(Number(establishment.id))}
            onSelect={(establishment) => toggle(Number(establishment.id))}
            header={
              atMax ? (
                <p role="status" className="px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                  Llegaste al máximo de {max} restaurantes por vez.
                </p>
              ) : undefined
            }
          />
        </PopoverContent>
      </Popover>

      {value.length > 0 && (
        <ul aria-label="Restaurantes elegidos" className="flex flex-wrap gap-1.5">
          {value.map((establishmentId) => (
            <li
              key={establishmentId}
              className="inline-flex max-w-full items-center gap-1 rounded-full bg-brand/10 py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-dark dark:bg-brand/15 dark:text-brand-lighter"
            >
              <span className="truncate">{nameOf(establishmentId)}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Quitar ${nameOf(establishmentId)}`}
                onClick={() => toggle(establishmentId)}
                className="rounded-full p-0.5 hover:bg-brand/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-1">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">¿Todos los restaurantes de un dueño? Elígelo y se agregan juntos.</p>
        {/* A fieldset disables the picker's button while the form is sent WITHOUT the picker's own `disabled`, which reads
            "Sin propietario" for an establishment with no owner and would swap this button's label. */}
        <fieldset disabled={disabled} className="m-0 min-w-0 border-0 p-0">
          <OwnerPicker
            value=""
            placeholder="Agregar los restaurantes de un dueño..."
            aria-label="Agregar los restaurantes de un dueño"
            onChange={(_userId, owner) => addOwnerEstablishments(owner.id, `${owner.firstName} ${owner.lastName}`.trim())}
          />
        </fieldset>
        {notice && (
          <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
            {notice}
          </p>
        )}
      </div>
    </div>
  );
};
