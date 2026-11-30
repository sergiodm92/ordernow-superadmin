'use client';

import * as React from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { EmptyState } from './EmptyState';

export interface DataTableColumn<T> {
  /** Stable id of the column; also the property read when there is no `render`. */
  key: string;
  /** Column title (a string, or a control such as a select-all checkbox). */
  label: React.ReactNode;
  /** The cell content. Without it the cell shows `item[key]`, or "-" when empty. */
  render?: (item: T) => React.ReactNode;
  /** Extra classes for the `td` of this column. */
  className?: string;
  /** Extra classes for the `th` of this column. */
  headerClassName?: string;
}

interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  /** A stable key per row (e.g. the id). */
  rowKey: (item: T) => string | number;
  /** Open the row (a click or Enter/Space on the row itself). Buttons inside the actions cell do not trigger it. */
  onRowClick?: (item: T) => void;
  /** What a screen reader says for a clickable row (e.g. "Ver el detalle de X"). Only with `onRowClick`. */
  rowLabel?: (item: T) => string;
  /** Last column: build the buttons of a row (see `RowActionButton`). */
  actions?: (item: T) => React.ReactNode;
  /** Header of the actions column. */
  actionsLabel?: string;
  /** Shown instead of the rows when `data` is empty. Default: a generic "Sin resultados". */
  emptyState?: React.ReactNode;
  /** Shows skeleton rows instead of the data. */
  isLoading?: boolean;
  className?: string;
}

const SKELETON_ROWS = 5;

/** Header row and cell colors of the table: the same gradient as the admin panel. */
const HEADER_ROW_CLASS =
  'bg-gradient-to-r from-brand-subtle/50 to-brand-secondary-subtle/50 dark:from-brand-dark/10 dark:to-brand-secondary-hover/10 border-b border-zinc-200/50 dark:border-zinc-700/50';
// px-3 (not the 16px of `ui/table`): 8px less on each side of every column keeps a 6-7 column table
// inside the 904px the content area has next to the expanded sidebar at 1280px.
const HEAD_CLASS = 'px-3 font-semibold text-zinc-700 dark:text-zinc-300';
const ROW_CLASS =
  'group/row border-b border-zinc-100/50 dark:border-zinc-700/50 hover:bg-gradient-to-r hover:from-brand-subtle/30 hover:to-brand-secondary-subtle/30 dark:hover:from-brand-dark/10 dark:hover:to-brand-secondary-hover/10 transition-colors duration-200';
const CLICKABLE_ROW_CLASS =
  'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand';

// When the table is wider than its box the actions column stays pinned to the right edge, so the
// buttons are reachable without scrolling sideways. It needs a solid fill (the rows scroll under it)
// and, while there is still content hidden to its right, a soft shadow on its left edge.
const STICKY_ACTIONS_CLASS = 'sticky right-0 z-[1] transition-shadow duration-200';
const STICKY_ACTIONS_SHADOW = 'shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)] dark:shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.5)]';
const STICKY_HEAD_FILL =
  'bg-white bg-gradient-to-r from-brand-secondary-subtle/50 to-brand-secondary-subtle/50 dark:bg-zinc-800 dark:from-brand-secondary-hover/10 dark:to-brand-secondary-hover/10';
const STICKY_CELL_FILL = 'bg-white group-hover/row:bg-brand-subtle dark:bg-zinc-800 dark:group-hover/row:bg-zinc-700';

const cellValue = (item: unknown, key: string): React.ReactNode => {
  const value = (item as Record<string, unknown> | null)?.[key];
  if (value === null || value === undefined || value === '') return '-';
  return value as React.ReactNode;
};

/** A real `table` (th/td) in the glass wrapper, with optional clickable rows and an actions column. */
export function DataTable<T>({
  data,
  columns,
  rowKey,
  onRowClick,
  rowLabel,
  actions,
  actionsLabel = 'Acciones',
  emptyState,
  isLoading = false,
  className,
}: DataTableProps<T>) {
  const columnCount = columns.length + (actions ? 1 : 0);

  // Is the table wider than its box (so the actions column must stick), and is there still content
  // hidden on the right (so its left edge gets a shadow)? Measured on the scroller `Table` renders.
  const tableRef = React.useRef<HTMLTableElement>(null);
  const [overflow, setOverflow] = React.useState({ overflowing: false, hiddenOnRight: false });
  React.useEffect(() => {
    const scroller = tableRef.current?.parentElement;
    if (!actions || !scroller) return;
    const measure = () => {
      const overflowing = scroller.scrollWidth > scroller.clientWidth + 1;
      const hiddenOnRight = overflowing && scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
      setOverflow((previous) =>
        previous.overflowing === overflowing && previous.hiddenOnRight === hiddenOnRight
          ? previous
          : { overflowing, hiddenOnRight }
      );
    };
    measure();
    scroller.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    if (tableRef.current) observer.observe(tableRef.current);
    return () => {
      scroller.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [actions, isLoading, data]);
  const stickyActions = overflow.overflowing;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-zinc-200/50 bg-white/80 shadow-sm backdrop-blur-sm dark:border-zinc-700/50 dark:bg-zinc-800/80',
        className
      )}
    >
      <Table ref={tableRef} aria-busy={isLoading || undefined}>
        <TableHeader>
          <TableRow className={HEADER_ROW_CLASS}>
            {columns.map((column) => (
              <TableHead key={column.key} className={cn(HEAD_CLASS, column.headerClassName)}>
                {column.label}
              </TableHead>
            ))}
            {actions && (
              <TableHead
                className={cn(
                  HEAD_CLASS,
                  'w-[100px] whitespace-nowrap',
                  stickyActions && [STICKY_ACTIONS_CLASS, STICKY_HEAD_FILL, overflow.hiddenOnRight && STICKY_ACTIONS_SHADOW]
                )}
              >
                {actionsLabel}
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            Array.from({ length: SKELETON_ROWS }, (_, row) => (
              <TableRow key={`skeleton-${row}`} className={ROW_CLASS} aria-hidden="true">
                {Array.from({ length: columnCount }, (_, cell) => (
                  <TableCell key={cell}>
                    <Skeleton className="h-4 w-full max-w-[160px]" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : data.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columnCount} className="p-0">
                {emptyState ?? <EmptyState icon={Inbox} message="Sin resultados" />}
              </TableCell>
            </TableRow>
          ) : (
            data.map((item) => {
              const key = rowKey(item);
              return (
                <TableRow
                  key={key}
                  className={cn(ROW_CLASS, onRowClick && CLICKABLE_ROW_CLASS)}
                  {...(onRowClick
                    ? {
                        tabIndex: 0,
                        'aria-label': rowLabel?.(item),
                        onClick: () => onRowClick(item),
                        // Only when the focus is on the row itself, not on a button inside it
                        onKeyDown: (event: React.KeyboardEvent<HTMLTableRowElement>) => {
                          if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                            event.preventDefault();
                            onRowClick(item);
                          }
                        },
                      }
                    : {})}
                >
                  {columns.map((column) => (
                    <TableCell key={`${key}-${column.key}`} className={cn('px-3 text-zinc-700 dark:text-zinc-300', column.className)}>
                      {column.render ? column.render(item) : cellValue(item, column.key)}
                    </TableCell>
                  ))}
                  {actions && (
                    <TableCell
                      className={cn(
                        'px-3',
                        stickyActions && [STICKY_ACTIONS_CLASS, STICKY_CELL_FILL, overflow.hiddenOnRight && STICKY_ACTIONS_SHADOW]
                      )}
                      onClick={onRowClick ? (event) => event.stopPropagation() : undefined}
                    >
                      <div className="flex items-center gap-1">{actions(item)}</div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}

const ACTION_TONE_CLASSES = {
  default: '',
  edit: 'hover:bg-brand-secondary-subtle dark:hover:bg-brand-secondary-hover/20 hover:text-brand-secondary-hover dark:hover:text-brand-secondary-light',
  danger: 'text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400',
} as const;

interface RowActionButtonProps {
  /** Required: the button only has an icon, so this is its accessible name (and its tooltip). */
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  /** `edit` hovers amber, `danger` is red. */
  tone?: keyof typeof ACTION_TONE_CLASSES;
  disabled?: boolean;
}

/** A 32px ghost icon button for the actions column of a `DataTable`. */
export const RowActionButton = ({ label, icon: Icon, onClick, tone = 'default', disabled }: RowActionButtonProps) => (
  <Button
    type="button"
    variant="ghost"
    size="sm"
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
    className={cn('h-8 w-8 p-0', ACTION_TONE_CLASSES[tone])}
  >
    <Icon className="h-4 w-4" aria-hidden="true" />
  </Button>
);
