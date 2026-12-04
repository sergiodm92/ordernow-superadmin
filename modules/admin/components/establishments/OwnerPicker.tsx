"use client";

import * as React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { cn } from "@/lib/utils";
import { USERS_QUERY_KEY, useUser } from "../../hooks/useUsers";
import { getUsersPageService, MAX_USER_SEARCH_LENGTH } from "../../services/userService";
import type { AdminUser } from "../../types/user";

const RESULTS_PER_SEARCH = 20;
const SEARCH_DEBOUNCE_MS = 300;

const userLabel = (user: Pick<AdminUser, "firstName" | "lastName" | "email">) =>
  `${user.firstName} ${user.lastName} (${user.email})`;

interface OwnerPickerProps extends Omit<React.ComponentPropsWithoutRef<typeof Button>, "value" | "onChange"> {
  /** Id of the chosen user, "" when none. */
  value: string;
  /** `owner` is the user just picked, so the caller can look at its roles without fetching it again. */
  onChange: (userId: string, owner: AdminUser) => void;
  /** What the button says while nothing is chosen. Default: "Seleccionar propietario...". */
  placeholder?: string;
}

/**
 * Picks the owner of an establishment by searching users on the server as the admin types
 * (GET /users/search), so any user can be found and not only the newest ones. It keeps its own query
 * and never touches the users store. The chosen owner is always visible: it is remembered when picked
 * and fetched by id (GET /users/{id}) when the dialog opens on an existing establishment.
 */
export const OwnerPicker = ({ value, onChange, disabled, className, placeholder = "Seleccionar propietario...", ...buttonProps }: OwnerPickerProps) => {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [picked, setPicked] = React.useState<AdminUser | null>(null);
  const text = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);

  const results = useQuery({
    queryKey: [USERS_QUERY_KEY, "owner-search", text],
    queryFn: () => getUsersPageService({ page: 0, size: RESULTS_PER_SEARCH, query: text }),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  const options = React.useMemo(() => results.data?.data ?? [], [results.data]);

  // Where the label of the chosen owner comes from: the pick made now, a loaded result, or by id.
  const known = picked?.id === value ? picked : options.find((user) => user.id === value);
  const fetched = useUser(value && !known ? value : undefined);
  const selected = known ?? fetched.data;

  // Disabled with no value: an existing establishment that has no owner (the owner cannot be set later).
  let label = disabled ? "Sin propietario" : placeholder;
  if (value) label = selected ? userLabel(selected) : fetched.isError ? "Propietario no disponible" : "Cargando propietario...";

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setSearch("");
  };

  return (
    // modal: this popover is portaled outside the Radix Dialog it lives in, and the dialog's scroll lock
    // swallows the wheel and touch events of anything outside it. A modal popover brings its own scroll
    // allowance, so the list can be scrolled.
    <Popover modal open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("w-full justify-between", !value && "text-muted-foreground", className)}
          {...buttonProps}
        >
          <span className="truncate">{label}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      {/* Always below the field (the picker is the last one of the dialog: flipping it above would cover
          the form). Without collision flipping the height is bounded by the room left under the field. */}
      <PopoverContent
        className="w-[--radix-popover-trigger-width] p-0"
        align="start"
        side="bottom"
        avoidCollisions={false}
      >
        {/* The server does the filtering: cmdk must not filter the (already filtered) results again */}
        <Command shouldFilter={false}>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            maxLength={MAX_USER_SEARCH_LENGTH}
            placeholder="Buscar por nombre o email..."
          />
          {/* 3.5rem: the search box above the list, plus the popover border and padding */}
          <CommandList className="max-h-[min(300px,calc(var(--radix-popover-content-available-height)_-_3.5rem))]">
            {results.isError ? (
              <p role="status" className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                No se pudo buscar usuarios.
              </p>
            ) : results.isPending ? (
              <p role="status" className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Buscando...
              </p>
            ) : (
              <>
                <CommandEmpty>No se encontraron usuarios.</CommandEmpty>
                <CommandGroup>
                  {options.map((user) => (
                    <CommandItem
                      key={user.id}
                      value={user.id}
                      onSelect={() => {
                        setPicked(user);
                        onChange(user.id, user);
                        handleOpenChange(false);
                      }}
                    >
                      <Check className={cn("mr-2 h-4 w-4 shrink-0", value === user.id ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                      <span className="truncate">{userLabel(user)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
