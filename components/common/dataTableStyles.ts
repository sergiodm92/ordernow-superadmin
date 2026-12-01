// The look of the panel's tables, shared by `DataTable` and the tables that need their own row structure
// (e.g. the establishments table, which nests rows under an owner). One place, so the tables cannot drift.

/** The glass box a table lives in. */
export const TABLE_WRAPPER_CLASS =
  'overflow-hidden rounded-lg border border-zinc-200/50 bg-white/80 shadow-sm backdrop-blur-sm dark:border-zinc-700/50 dark:bg-zinc-800/80';

/** Header row and cell colors of the table: the same gradient as the admin panel. */
export const HEADER_ROW_CLASS =
  'bg-gradient-to-r from-brand-subtle/50 to-brand-secondary-subtle/50 dark:from-brand-dark/10 dark:to-brand-secondary-hover/10 border-b border-zinc-200/50 dark:border-zinc-700/50';

// px-3 (not the 16px of `ui/table`): 8px less on each side of every column keeps a 6-7 column table
// inside the 904px the content area has next to the expanded sidebar at 1280px.
export const HEAD_CLASS = 'px-3 font-semibold text-zinc-700 dark:text-zinc-300';

export const ROW_CLASS =
  'group/row border-b border-zinc-100/50 dark:border-zinc-700/50 hover:bg-gradient-to-r hover:from-brand-subtle/30 hover:to-brand-secondary-subtle/30 dark:hover:from-brand-dark/10 dark:hover:to-brand-secondary-hover/10 transition-colors duration-200';

export const CLICKABLE_ROW_CLASS =
  'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand';

// When the table is wider than its box the actions column stays pinned to the right edge, so the
// buttons are reachable without scrolling sideways. It needs a solid fill (the rows scroll under it)
// and, while there is still content hidden to its right, a soft shadow on its left edge.
export const STICKY_ACTIONS_CLASS = 'sticky right-0 z-[1] transition-shadow duration-200';
export const STICKY_ACTIONS_SHADOW =
  'shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)] dark:shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.5)]';
export const STICKY_HEAD_FILL =
  'bg-white bg-gradient-to-r from-brand-secondary-subtle/50 to-brand-secondary-subtle/50 dark:bg-zinc-800 dark:from-brand-secondary-hover/10 dark:to-brand-secondary-hover/10';
export const STICKY_CELL_FILL = 'bg-white group-hover/row:bg-brand-subtle dark:bg-zinc-800 dark:group-hover/row:bg-zinc-700';

// Tables that nest rows under a group row (the establishments by owner, the users by establishment).

// The group row is the heavier band: a solid fill (not a translucent one) so the pinned actions cell matches it.
export const GROUP_ROW_CLASS =
  'group/row cursor-pointer border-b border-zinc-200/70 bg-zinc-100 transition-colors duration-200 hover:bg-zinc-200 dark:border-zinc-700/50 dark:bg-zinc-900 dark:hover:bg-zinc-950';
export const GROUP_STICKY_FILL =
  'bg-zinc-100 group-hover/row:bg-zinc-200 dark:bg-zinc-900 dark:group-hover/row:bg-zinc-950';
export const GUIDE_LINE_CLASS = 'absolute bg-zinc-300 dark:bg-zinc-600';
// A brand rail on the left edge runs from an open group row through its nested rows: one block.
export const RAIL_CLASS = 'absolute inset-y-0 left-0 w-[3px]';

export const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background';

/** Whether the table is wider than its box (the actions column sticks) and has content hidden on its right (a shadow). */
export interface StickyState {
  active: boolean;
  shadow: boolean;
}

/** Classes of a cell of the pinned actions column, or `false` while the table fits its box. */
export const stickyCellClass = (sticky: StickyState, fill: string) =>
  sticky.active && [STICKY_ACTIONS_CLASS, fill, sticky.shadow && STICKY_ACTIONS_SHADOW];
