"use client";

import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useEstablishmentsOverview } from "@/modules/admin/hooks/useEstablishmentsOverview";
import type { EstablishmentOverview } from "@/modules/admin/types/establishment";

/** "La Parrilla · La Plata". */
export const establishmentLabel = (establishment: Pick<EstablishmentOverview, "name" | "city">): string =>
  establishment.city ? `${establishment.name} · ${establishment.city}` : establishment.name;

/** What cmdk matches the typed text against: name, city, the owner's email and the id. */
const searchValue = (establishment: EstablishmentOverview): string =>
  `${establishment.name} ${establishment.city ?? ""} ${establishment.owner?.email ?? ""} ${establishment.id}`;

const byName = (a: EstablishmentOverview, b: EstablishmentOverview) => a.name.localeCompare(b.name, "es");

/** The establishments of the platform (GET /establishments/overview), sorted by name, loaded when `enabled`. */
export const useEstablishmentOptions = (enabled: boolean) => {
  const overview = useEstablishmentsOverview(enabled);
  const options = React.useMemo(() => [...(overview.data ?? [])].sort(byName), [overview.data]);
  return { options, isPending: enabled && overview.isPending, isError: overview.isError, refetch: overview.refetch };
};

const STATUS_CLASS = "py-6 text-center text-sm text-zinc-500 dark:text-zinc-400";

interface EstablishmentListProps {
  options: EstablishmentOverview[];
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  isSelected: (establishment: EstablishmentOverview) => boolean;
  onSelect: (establishment: EstablishmentOverview) => void;
  /** The option that clears the choice, when the picker has one. */
  clearLabel?: string;
  onClear?: () => void;
  isClearSelected?: boolean;
  /** A line under the search box (e.g. how many are chosen). */
  header?: React.ReactNode;
}

/** The search box and the list of restaurants inside a picker's popover. The text is matched here, in the browser. */
export const EstablishmentList = ({
  options,
  isPending,
  isError,
  onRetry,
  isSelected,
  onSelect,
  clearLabel,
  onClear,
  isClearSelected,
  header,
}: EstablishmentListProps) => (
  <Command>
    <CommandInput placeholder="Buscar por nombre, ciudad o email del dueño..." />
    {header}
    <CommandList className="max-h-[min(300px,calc(var(--radix-popover-content-available-height)_-_3.5rem))]">
      {isError ? (
        <div role="status" className={STATUS_CLASS}>
          No se pudieron cargar los restaurantes.{" "}
          <button type="button" onClick={onRetry} className="font-medium text-brand-dark underline-offset-2 hover:underline dark:text-brand-lighter">
            Reintentar
          </button>
        </div>
      ) : isPending ? (
        <p role="status" className={STATUS_CLASS}>
          Cargando restaurantes...
        </p>
      ) : (
        <>
          <CommandEmpty>No se encontraron restaurantes.</CommandEmpty>
          <CommandGroup>
            {clearLabel && onClear && (
              <CommandItem value="__all__ todos" onSelect={onClear}>
                <Check className={cn("mr-2 h-4 w-4 shrink-0", isClearSelected ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                {clearLabel}
              </CommandItem>
            )}
            {options.map((establishment) => (
              <CommandItem key={establishment.id} value={searchValue(establishment)} onSelect={() => onSelect(establishment)}>
                <Check className={cn("mr-2 h-4 w-4 shrink-0", isSelected(establishment) ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate">{establishmentLabel(establishment)}</span>
                  <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">{establishment.owner?.email ?? "Sin dueño"}</span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        </>
      )}
    </CommandList>
  </Command>
);

interface EstablishmentPickerProps extends Omit<React.ComponentPropsWithoutRef<typeof Button>, "value" | "onChange"> {
  /** Id of the chosen restaurant, null when none. */
  value: number | null;
  /** `establishment` is the one just picked (null when the choice was cleared). */
  onChange: (id: number | null, establishment: EstablishmentOverview | null) => void;
  /** What the button says while nothing is chosen. */
  placeholder?: string;
  /** Adds a first option that clears the choice (a filter's "Todos los restaurantes"). Without it a choice cannot be cleared. */
  clearLabel?: string;
}

/**
 * Picks ONE restaurant from the whole platform, searching by name, city or owner email as the admin types.
 * The list comes from the establishments overview (one call, cached), so it is filtered in the browser.
 */
export const EstablishmentPicker = ({
  value,
  onChange,
  placeholder = "Elige un restaurante...",
  clearLabel,
  disabled,
  className,
  ...buttonProps
}: EstablishmentPickerProps) => {
  const [open, setOpen] = React.useState(false);
  const { options, isPending, isError, refetch } = useEstablishmentOptions(open || value !== null);

  const selected = value === null ? undefined : options.find((establishment) => Number(establishment.id) === value);
  let label = placeholder;
  if (value !== null) label = selected ? establishmentLabel(selected) : isError ? `Restaurante #${value}` : "Cargando restaurante...";

  const pick = (id: number | null, establishment: EstablishmentOverview | null) => {
    onChange(id, establishment);
    setOpen(false);
  };

  return (
    // modal: the popover is portaled outside the Radix Dialog it may live in, and the dialog's scroll lock
    // would swallow the wheel and touch events of the list. A modal popover brings its own scroll allowance.
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("w-full justify-between", value === null && "text-muted-foreground", className)}
          {...buttonProps}
        >
          <span className="truncate">{label}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[260px] p-0" align="start" side="bottom" avoidCollisions={false}>
        <EstablishmentList
          options={options}
          isPending={isPending}
          isError={isError}
          onRetry={() => refetch()}
          isSelected={(establishment) => Number(establishment.id) === value}
          onSelect={(establishment) => pick(Number(establishment.id), establishment)}
          clearLabel={clearLabel}
          onClear={() => pick(null, null)}
          isClearSelected={value === null}
        />
      </PopoverContent>
    </Popover>
  );
};
