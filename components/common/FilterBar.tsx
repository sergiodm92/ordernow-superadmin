'use client';

import * as React from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface FilterBarSelect {
  /** Stable id of the filter. */
  key: string;
  /** Accessible name of the dropdown (and its placeholder when the value is empty). */
  label: string;
  /** Selected value; '' means "all". */
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** Text of the "no filter" option. */
  allLabel?: string;
}

interface FilterBarProps {
  /** Text of the search box. Leave it (and `onSearchChange`) out for a list the backend cannot search: no box is drawn. */
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  /** Cap on the search text (e.g. what the backend accepts). */
  searchMaxLength?: number;
  /** Dropdown filters, rendered next to the search box. */
  filters?: FilterBarSelect[];
  /** Shows a "Limpiar" button when there is a search text or an active filter. */
  onClear?: () => void;
  /** A control passed as `children` holds a value: counts as an active filter, so "Limpiar" shows. */
  childrenActive?: boolean;
  /** Any other control (a switch, a date picker...) placed after the filters. */
  children?: React.ReactNode;
  className?: string;
}

// Radix Select does not allow an item with an empty value: this stands for "all".
const ALL = '__all__';

// The border is zinc-300 (not 50% zinc-200): on a white card the lighter one disappears in light mode.
const FIELD_CLASS =
  'bg-white/80 dark:bg-zinc-800/80 backdrop-blur-sm border-zinc-300 dark:border-zinc-700/50 focus-visible:border-brand focus-visible:ring-brand/40';

const NO_FILTERS: FilterBarSelect[] = [];

/** Search box plus optional dropdown filters. Controlled: the page owns the values. */
export const FilterBar = ({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Buscar...',
  searchMaxLength,
  filters = NO_FILTERS,
  onClear,
  childrenActive = false,
  children,
  className,
}: FilterBarProps) => {
  const hasActive = searchValue !== '' || childrenActive || filters.some((filter) => filter.value !== '');

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {onSearchChange && (
        <div className="relative min-w-[200px] flex-1">
          <Search
            // z-10: the input's backdrop blur makes it a stacking context painted over a plain icon
            className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-zinc-500 dark:text-zinc-400"
            aria-hidden="true"
          />
          <Input
            type="text"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={searchValue}
            maxLength={searchMaxLength}
            onChange={(event) => onSearchChange(event.target.value)}
            className={cn('w-full pl-9', FIELD_CLASS)}
          />
        </div>
      )}

      {filters.map((filter) => (
        <Select
          key={filter.key}
          value={filter.value || ALL}
          onValueChange={(value) => filter.onChange(value === ALL ? '' : value)}
        >
          <SelectTrigger aria-label={filter.label} className={cn('w-full sm:w-[230px]', FIELD_CLASS)}>
            <SelectValue placeholder={filter.label} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{filter.allLabel ?? 'Todos'}</SelectItem>
            {filter.options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}

      {children}

      {onClear && hasActive && (
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          <X className="mr-1 h-4 w-4" aria-hidden="true" />
          Limpiar
        </Button>
      )}
    </div>
  );
};
