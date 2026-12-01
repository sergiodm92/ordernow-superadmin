"use client";

import * as React from "react";
import {
  Armchair,
  BookOpen,
  Building2,
  ChevronRight,
  Package,
  Pencil,
  Tags,
  Trash2,
  UserX,
  Users,
  type LucideIcon,
} from "lucide-react";
import { BrandChip } from "@/components/common/BrandChip";
import { RowActionButton } from "@/components/common/DataTable";
import {
  HEADER_ROW_CLASS,
  HEAD_CLASS,
  ROW_CLASS,
  STICKY_ACTIONS_CLASS,
  STICKY_ACTIONS_SHADOW,
  STICKY_CELL_FILL,
  STICKY_HEAD_FILL,
  TABLE_WRAPPER_CLASS,
} from "@/components/common/dataTableStyles";
import { InitialsAvatar } from "@/components/common/InitialsAvatar";
import { useStickyActions } from "@/components/common/useStickyActions";
import { getUserDisplayName, getUserInitials } from "@/components/layouts/sidebarProfile";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { EstablishmentCounts, EstablishmentOverview } from "../../types/establishment";
import { COUNT_KEYS, type CountKey, type OwnerGroup } from "../../utils/establishmentGroups";

interface CountColumn {
  key: CountKey;
  label: string;
  icon: LucideIcon;
  /** What the figure counts: the tooltip of the header (the backend's definition, in plain words). */
  definition: string;
}

const COUNT_COLUMNS: Record<CountKey, CountColumn> = {
  users: {
    key: "users",
    label: "Usuarios",
    icon: Users,
    definition: "Empleados activos con cuenta de usuario. No se cuenta al propietario.",
  },
  tables: {
    key: "tables",
    label: "Mesas",
    icon: Armchair,
    definition: "Mesas del salón, de todos los pisos.",
  },
  products: {
    key: "products",
    label: "Productos",
    icon: Package,
    definition: "Productos del catálogo (simples y combos), estén disponibles o no.",
  },
  menus: {
    key: "menus",
    label: "Menús",
    icon: BookOpen,
    definition: "Menús del establecimiento, incluido el menú por defecto.",
  },
  categories: {
    key: "categories",
    label: "Categorías",
    icon: Tags,
    definition: "Categorías del establecimiento, incluida la categoría por defecto.",
  },
};

// The first column takes whatever the others leave (max-w-0 lets its text truncate instead of widening the table).
const NAME_CELL_CLASS = "w-full max-w-0";
// Narrow, centered count columns (icon over label): they leave the first column the room for names and contact details.
const COUNT_HEAD_CLASS = "whitespace-nowrap px-2 text-center";
const COUNT_CELL_CLASS = "whitespace-nowrap px-2 py-3 text-center tabular-nums";
const ACTIONS_CELL_CLASS = "px-3 py-3";

// The owner row is the heavier band: a solid fill (not a translucent one) so the pinned actions cell matches it.
const GROUP_ROW_CLASS =
  "group/row cursor-pointer border-b border-zinc-200/70 bg-zinc-100 transition-colors duration-200 hover:bg-zinc-200 dark:border-zinc-700/50 dark:bg-zinc-900 dark:hover:bg-zinc-950";
const GROUP_STICKY_FILL =
  "bg-zinc-100 group-hover/row:bg-zinc-200 dark:bg-zinc-900 dark:group-hover/row:bg-zinc-950";
const GUIDE_LINE_CLASS = "absolute bg-zinc-300 dark:bg-zinc-600";
// A brand rail on the left edge runs from an open owner row through its establishments: one block.
const RAIL_CLASS = "absolute inset-y-0 left-0 w-[3px]";

const FOCUS_RING_CLASS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background";

const SKELETON_ROWS = 5;

export const pluralizeEstablishments = (count: number) =>
  count === 1 ? "1 establecimiento" : `${count} establecimientos`;

const joinParts = (...parts: (string | null | undefined)[]) =>
  parts.filter((part): part is string => Boolean(part && part.trim())).join(" · ");

interface StickyState {
  active: boolean;
  shadow: boolean;
}

const stickyCellClass = (sticky: StickyState, fill: string) =>
  sticky.active && [STICKY_ACTIONS_CLASS, fill, sticky.shadow && STICKY_ACTIONS_SHADOW];

const rowDomId = (establishmentId: number) => `establishment-row-${establishmentId}`;

interface GroupedEstablishmentsTableProps {
  groups: OwnerGroup[];
  /** Keys of the owner groups that are open. */
  expanded: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  onEdit: (establishment: EstablishmentOverview) => void;
  onDelete: (establishment: EstablishmentOverview) => void;
  /** The establishment whose record is being loaded to edit it: its edit button waits. */
  editingId?: number | null;
  isLoading?: boolean;
  /** Shown instead of the rows when there are no groups. */
  emptyState: React.ReactNode;
  className?: string;
}

/**
 * The establishments, grouped by owner: an owner with several establishments is a summary row (their
 * totals) that opens to its establishments; an owner with one is a flat row. The look is the one of
 * `DataTable` (same classes, same pinned actions column), but the rows are not a flat list of one type.
 */
export function GroupedEstablishmentsTable({
  groups,
  expanded,
  onToggleGroup,
  onEdit,
  onDelete,
  editingId = null,
  isLoading = false,
  emptyState,
  className,
}: GroupedEstablishmentsTableProps) {
  const { tableRef, stickyActions, shadowOnLeft } = useStickyActions(true, isLoading ? null : groups);
  const sticky: StickyState = { active: stickyActions, shadow: shadowOnLeft };
  const columnCount = COUNT_KEYS.length + 2;

  return (
    <TooltipProvider delayDuration={150}>
      <div className={cn(TABLE_WRAPPER_CLASS, className)}>
        {/* min-w: below it the box scrolls sideways (and the actions column pins) instead of squeezing the names */}
        <Table
          ref={tableRef}
          aria-label="Establecimientos agrupados por propietario"
          aria-busy={isLoading || undefined}
          className="min-w-[760px]"
        >
          <TableHeader>
            <TableRow className={HEADER_ROW_CLASS}>
              <TableHead className={cn(HEAD_CLASS, "w-full")}>Propietario / Establecimiento</TableHead>
              {COUNT_KEYS.map((key) => (
                <TableHead key={key} className={cn(HEAD_CLASS, COUNT_HEAD_CLASS)}>
                  <CountHeader column={COUNT_COLUMNS[key]} />
                </TableHead>
              ))}
              <TableHead
                className={cn(
                  HEAD_CLASS,
                  "w-[100px] whitespace-nowrap",
                  stickyCellClass(sticky, STICKY_HEAD_FILL)
                )}
              >
                Acciones
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: SKELETON_ROWS }, (_, row) => (
                <TableRow key={`skeleton-${row}`} className={ROW_CLASS} aria-hidden="true">
                  <TableCell className={cn(NAME_CELL_CLASS, "px-3 py-3")}>
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Skeleton className="h-4 w-full max-w-[180px]" />
                        <Skeleton className="h-3 w-full max-w-[120px]" />
                      </div>
                    </div>
                  </TableCell>
                  {COUNT_KEYS.map((key) => (
                    <TableCell key={key} className="px-2 py-3">
                      <Skeleton className="mx-auto h-4 w-8" />
                    </TableCell>
                  ))}
                  <TableCell className={ACTIONS_CELL_CLASS}>
                    <Skeleton className="h-4 w-16" />
                  </TableCell>
                </TableRow>
              ))
            ) : groups.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columnCount} className="p-0">
                  {emptyState}
                </TableCell>
              </TableRow>
            ) : (
              groups.map((group) =>
                group.expandable ? (
                  <OwnerGroupRows
                    key={group.key}
                    group={group}
                    open={expanded.has(group.key)}
                    onToggle={() => onToggleGroup(group.key)}
                    sticky={sticky}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    editingId={editingId}
                  />
                ) : (
                  <EstablishmentRow
                    key={group.key}
                    establishment={group.establishments[0]}
                    showOwner
                    sticky={sticky}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    editingId={editingId}
                  />
                )
              )
            )}
          </TableBody>
        </Table>
      </div>
    </TooltipProvider>
  );
}

/** The title of a count column, with the definition of the figure in a tooltip (hover and keyboard focus). */
function CountHeader({ column }: { column: CountColumn }) {
  const descriptionId = React.useId();
  const { icon: Icon, label, definition } = column;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-describedby={descriptionId}
          className={cn(
            "inline-flex cursor-help flex-col items-center gap-0.5 whitespace-nowrap rounded-sm text-xs font-semibold",
            FOCUS_RING_CLASS
          )}
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {label}
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-[260px] text-center">{definition}</TooltipContent>
      {/* Always in the page for screen readers (the tooltip itself only exists while it is open). */}
      <span id={descriptionId} className="sr-only">
        {definition}
      </span>
    </Tooltip>
  );
}

function CountCells({ counts, strong }: { counts: EstablishmentCounts; strong?: boolean }) {
  return (
    <>
      {COUNT_KEYS.map((key) => (
        <TableCell
          key={key}
          className={cn(
            COUNT_CELL_CLASS,
            counts[key] === 0
              ? "text-zinc-500 dark:text-zinc-400"
              : cn("text-zinc-900 dark:text-white", strong ? "font-semibold" : "font-medium")
          )}
        >
          {counts[key]}
        </TableCell>
      ))}
    </>
  );
}

/** A square building icon: marks an establishment, as the avatar marks an owner. */
function EstablishmentMark() {
  return (
    <div
      aria-hidden="true"
      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-dark dark:bg-brand/15 dark:text-brand-lighter"
    >
      <Building2 className="h-4 w-4" />
    </div>
  );
}

interface OwnerGroupRowsProps {
  group: OwnerGroup;
  open: boolean;
  onToggle: () => void;
  sticky: StickyState;
  onEdit: (establishment: EstablishmentOverview) => void;
  onDelete: (establishment: EstablishmentOverview) => void;
  editingId: number | null;
}

/** The summary row of an owner with several establishments, and (while open) those establishments nested under it. */
function OwnerGroupRows({ group, open, onToggle, sticky, onEdit, onDelete, editingId }: OwnerGroupRowsProps) {
  const { owner } = group;
  const name = owner ? getUserDisplayName(owner) : "Sin propietario";
  const nestedIds = group.establishments.map((establishment) => rowDomId(establishment.id)).join(" ");

  return (
    <>
      <TableRow className={GROUP_ROW_CLASS} data-state={open ? "open" : "closed"} onClick={onToggle}>
        <TableCell className={cn(NAME_CELL_CLASS, "relative px-3 py-3")}>
          {open && <span aria-hidden="true" className={cn(RAIL_CLASS, "bg-brand")} />}
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={nestedIds}
              aria-label={`Establecimientos de ${name}`}
              // The row toggles on click too; the button must not toggle it a second time.
              onClick={(event) => {
                event.stopPropagation();
                onToggle();
              }}
              className={cn(
                "flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-700",
                FOCUS_RING_CLASS
              )}
            >
              <ChevronRight
                className={cn("h-4 w-4 transition-transform duration-200 motion-reduce:transition-none", open && "rotate-90")}
                aria-hidden="true"
              />
            </button>
            {owner ? (
              <InitialsAvatar initials={getUserInitials(owner)} />
            ) : (
              <InitialsAvatar className="from-zinc-400 to-zinc-500 dark:from-zinc-600 dark:to-zinc-500">
                <UserX className="h-4 w-4" />
              </InitialsAvatar>
            )}
            <div className="min-w-0 flex-1">
              {/* The pill drops under the name when both do not fit, so a long name is not cut for it. */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="max-w-full truncate font-semibold text-zinc-900 dark:text-white" title={name}>
                  {name}
                </span>
                <BrandChip className="shrink-0 whitespace-nowrap">{pluralizeEstablishments(group.establishmentCount)}</BrandChip>
              </div>
              {owner && (
                <p className="truncate text-xs text-zinc-500 dark:text-zinc-400" title={owner.email}>
                  {owner.email}
                </p>
              )}
            </div>
          </div>
        </TableCell>
        <CountCells counts={group.totals} strong />
        <TableCell className={cn(ACTIONS_CELL_CLASS, stickyCellClass(sticky, GROUP_STICKY_FILL))} />
      </TableRow>

      {open &&
        group.establishments.map((establishment, index) => (
          <EstablishmentRow
            key={establishment.id}
            establishment={establishment}
            nested={{ isLast: index === group.establishments.length - 1 }}
            sticky={sticky}
            onEdit={onEdit}
            onDelete={onDelete}
            editingId={editingId}
          />
        ))}
    </>
  );
}

interface EstablishmentRowProps {
  establishment: EstablishmentOverview;
  /** Drawn under an owner row (indented, with a guide line). */
  nested?: { isLast: boolean };
  /** A flat row: the owner is not on a row of their own, so a muted line names them. */
  showOwner?: boolean;
  sticky: StickyState;
  onEdit: (establishment: EstablishmentOverview) => void;
  onDelete: (establishment: EstablishmentOverview) => void;
  editingId: number | null;
}

/** One establishment: name, address, contact, its own counts and the edit and delete actions. */
function EstablishmentRow({ establishment, nested, showOwner, sticky, onEdit, onDelete, editingId }: EstablishmentRowProps) {
  const location = joinParts(establishment.address, establishment.city);
  const contact = joinParts(establishment.phone, establishment.email);
  // The email is not repeated when it already is the name (an owner with no first name is shown by email).
  const ownerLine =
    showOwner && establishment.owner
      ? joinParts(getUserDisplayName(establishment.owner), establishment.owner.firstName ? establishment.owner.email : null)
      : "";

  return (
    <TableRow id={rowDomId(establishment.id)} className={ROW_CLASS}>
      <TableCell className={cn(NAME_CELL_CLASS, "py-3 pr-3", nested ? "relative pl-12" : "pl-3")}>
        {nested && (
          <>
            <span aria-hidden="true" className={cn(RAIL_CLASS, "bg-brand/40")} />
            <span
              aria-hidden="true"
              className={cn(GUIDE_LINE_CLASS, "left-[25px] top-0 w-px", nested.isLast ? "h-1/2" : "h-full")}
            />
            <span aria-hidden="true" className={cn(GUIDE_LINE_CLASS, "left-[25px] top-1/2 h-px w-5")} />
          </>
        )}
        <div className="flex items-center gap-2">
          {/* A flat row keeps the width of the chevron, so its name lines up with the owner rows' names. */}
          {!nested && <span aria-hidden="true" className="h-7 w-7 flex-shrink-0" />}
          <EstablishmentMark />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-zinc-900 dark:text-white" title={establishment.name}>
              {establishment.name}
            </p>
            {location && (
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400" title={location}>
                {location}
              </p>
            )}
            {contact && (
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400" title={contact}>
                {contact}
              </p>
            )}
            {ownerLine && (
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400" title={ownerLine}>
                Dueño: {ownerLine}
              </p>
            )}
          </div>
        </div>
      </TableCell>
      <CountCells counts={establishment.counts} />
      <TableCell className={cn(ACTIONS_CELL_CLASS, stickyCellClass(sticky, STICKY_CELL_FILL))}>
        <div className="flex items-center gap-1">
          <RowActionButton
            label={`Editar ${establishment.name}`}
            icon={Pencil}
            tone="edit"
            disabled={editingId === establishment.id}
            onClick={() => onEdit(establishment)}
          />
          <RowActionButton
            label={`Eliminar ${establishment.name}`}
            icon={Trash2}
            tone="danger"
            onClick={() => onDelete(establishment)}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}
