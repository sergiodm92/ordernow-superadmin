"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, ChevronRight, Eye, Pencil, Trash2, UserX } from "lucide-react";
import { BrandChip } from "@/components/common/BrandChip";
import { RowActionButton } from "@/components/common/DataTable";
import {
  FOCUS_RING_CLASS,
  GROUP_ROW_CLASS,
  GROUP_STICKY_FILL,
  GUIDE_LINE_CLASS,
  HEADER_ROW_CLASS,
  HEAD_CLASS,
  RAIL_CLASS,
  ROW_CLASS,
  STICKY_CELL_FILL,
  STICKY_HEAD_FILL,
  TABLE_WRAPPER_CLASS,
  stickyCellClass,
  type StickyState,
} from "@/components/common/dataTableStyles";
import { ErrorState } from "@/components/common/ErrorState";
import { InitialsAvatar } from "@/components/common/InitialsAvatar";
import { Pager } from "@/components/common/Pager";
import { StatusPill } from "@/components/common/StatusPill";
import { useStickyActions } from "@/components/common/useStickyActions";
import { getUserDisplayName } from "@/components/layouts/sidebarProfile";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { Plan } from "../../types/plan";
import type { SubscriptionSummary } from "../../types/subscription";
import type { AdminUser } from "../../types/user";
import {
  UNASSIGNED_GROUP_KEY,
  memberPlanToSubscription,
  memberToAdminUser,
  type MemberEntry,
  type MemberGroup,
} from "../../utils/establishmentMembers";
import { establishmentDetailPath } from "../../utils/establishmentDetail";
import { EstablishmentMark } from "../establishments/EstablishmentMark";
import { ChangePlanDialog } from "./ChangePlanDialog";
import { AccountStatusPill, NoValue, PlanCell, UserIdentity, type UserRowHandlers } from "./userCells";
import { UserRoles } from "./UserRoles";

// user, roles, plan, state and the pinned actions column
const COLUMN_COUNT = 5;
// A group row spans everything but the actions column, which stays empty (a group has no actions).
const GROUP_SPAN = COLUMN_COUNT - 1;
const SKELETON_GROUPS = 4;
const SKELETON_USERS = 3;

const ACTIONS_CELL_CLASS = "px-3 py-3";

/** Said on every row of an owner that has several establishments, because each row is the same account. */
export const MULTI_OWNER_HINT =
  "Esta cuenta aparece en cada uno de sus establecimientos; editar, cambiar el plan o eliminar afecta a la cuenta completa";

export const pluralizePeople = (count: number) => (count === 1 ? "1 persona" : `${count} personas`);
export const pluralizeAccounts = (count: number) => (count === 1 ? "1 cuenta" : `${count} cuentas`);

const joinParts = (...parts: (string | null | undefined)[]) =>
  parts.filter((part): part is string => Boolean(part && part.trim())).join(" · ");

const memberRowId = (groupKey: string, userId: string) => `member-row-${groupKey}-${userId}`;

/** What the "Sin establecimiento" group needs: the page of accounts that belong to no establishment. */
export interface UnassignedGroupData {
  /** The accounts to draw (the page, after the role and state filters). */
  users: AdminUser[];
  /** How many accounts there are in all, over every page (the server's count). */
  total: number;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  /** 0-based. */
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  /** The pager waits while the next page loads. */
  pagerDisabled?: boolean;
  /** Shown instead of the rows when the group is open and has none. */
  emptyMessage: string;
}

interface GroupedUsersTableProps extends UserRowHandlers {
  groups: MemberGroup[];
  /** The establishments are loading: skeleton groups. */
  isLoading: boolean;
  /** The establishments could not be loaded: an error with a retry, in place of the groups. */
  isError: boolean;
  onRetry: () => void;
  /** Shown instead of the groups when there are none. */
  emptyState: React.ReactNode;
  isOpen: (key: string) => boolean;
  onToggleGroup: (key: string) => void;
  unassigned: UnassignedGroupData;
  /** The plans an owner can be given. */
  plans: Plan[];
  /** Id of the logged-in user: nobody changes their own role. */
  currentUserId?: string | null;
  className?: string;
}

/**
 * The accounts of the platform nested under the establishment they belong to: a group row per
 * establishment that opens to its members (the owner first), and a last group for the accounts that belong
 * to none. It looks like the establishments table (same classes, same pinned actions column) and its
 * member rows have the same cells as the flat list.
 */
export function GroupedUsersTable({
  groups,
  isLoading,
  isError,
  onRetry,
  emptyState,
  isOpen,
  onToggleGroup,
  unassigned,
  plans,
  currentUserId,
  onEdit,
  onDelete,
  onChangeRole,
  className,
}: GroupedUsersTableProps) {
  const remeasureKey = React.useMemo(() => ({ groups, users: unassigned.users }), [groups, unassigned.users]);
  const { tableRef, stickyActions, shadowOnLeft } = useStickyActions(true, isLoading ? null : remeasureKey);
  const sticky: StickyState = { active: stickyActions, shadow: shadowOnLeft };
  const rowProps = { sticky, plans, currentUserId, onEdit, onDelete, onChangeRole };
  const unassignedOpen = isOpen(UNASSIGNED_GROUP_KEY);

  return (
    <div className="space-y-3">
      <div className={cn(TABLE_WRAPPER_CLASS, className)}>
        {/*
          Fixed layout: the columns keep their width whether the groups are open or closed (a group row spans
          them, so with an automatic layout they would jump as rows come and go), and the first one (whatever
          the others leave) truncates a long name instead of widening the table. min-w: below it the box
          scrolls sideways (and the actions column pins) instead of squeezing the names.
        */}
        <Table
          ref={tableRef}
          aria-label="Usuarios agrupados por establecimiento"
          aria-busy={isLoading || undefined}
          className="min-w-[860px] table-fixed"
        >
          <TableHeader>
            <TableRow className={HEADER_ROW_CLASS}>
              <TableHead className={HEAD_CLASS}>Establecimiento / Usuario</TableHead>
              <TableHead className={cn(HEAD_CLASS, "w-[240px] whitespace-nowrap")}>Roles</TableHead>
              <TableHead className={cn(HEAD_CLASS, "w-[120px] whitespace-nowrap")}>Plan</TableHead>
              <TableHead className={cn(HEAD_CLASS, "w-[148px] whitespace-nowrap")}>Estado</TableHead>
              <TableHead
                className={cn(HEAD_CLASS, "w-[120px] whitespace-nowrap", stickyCellClass(sticky, STICKY_HEAD_FILL))}
              >
                Acciones
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: SKELETON_GROUPS }, (_, row) => (
                <TableRow key={`skeleton-${row}`} className={ROW_CLASS} aria-hidden="true">
                  <TableCell colSpan={GROUP_SPAN} className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
                      <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Skeleton className="h-4 w-full max-w-[200px]" />
                        <Skeleton className="h-3 w-full max-w-[140px]" />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className={ACTIONS_CELL_CLASS} />
                </TableRow>
              ))
            ) : isError ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={COLUMN_COUNT} className="p-0">
                  <ErrorState
                    message="No se pudieron cargar los establecimientos y sus usuarios."
                    onRetry={onRetry}
                    className="py-6"
                  />
                </TableCell>
              </TableRow>
            ) : groups.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={COLUMN_COUNT} className="p-0">
                  {emptyState}
                </TableCell>
              </TableRow>
            ) : (
              groups.map((group) => (
                <EstablishmentGroupRows
                  key={group.key}
                  group={group}
                  open={isOpen(group.key)}
                  onToggle={() => onToggleGroup(group.key)}
                  {...rowProps}
                />
              ))
            )}

            <UnassignedGroupRows
              data={unassigned}
              open={unassignedOpen}
              onToggle={() => onToggleGroup(UNASSIGNED_GROUP_KEY)}
              {...rowProps}
            />
          </TableBody>
        </Table>
      </div>

      {unassignedOpen && !unassigned.isError && unassigned.totalPages > 1 && (
        <div>
          <p className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">Cuentas sin establecimiento</p>
          <Pager
            page={unassigned.page}
            totalPages={unassigned.totalPages}
            onPageChange={unassigned.onPageChange}
            disabled={unassigned.pagerDisabled}
            className="mt-0"
          />
        </div>
      )}
    </div>
  );
}

interface GroupToggleProps {
  open: boolean;
  /** Ids of the rows the button opens. */
  controls: string;
  label: string;
  onToggle: () => void;
}

/** The chevron: a real button (Enter and Space work), the only focus stop of a group row. */
function GroupToggle({ open, controls, label, onToggle }: GroupToggleProps) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls || undefined}
      aria-label={label}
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
  );
}

interface GroupRowProps {
  /** Where the group's own page is (an establishment's detail): a small "Ver detalle" link that does not toggle the group. */
  detail?: { href: string; label: string };
  open: boolean;
  onToggle: () => void;
  controls: string;
  toggleLabel: string;
  mark: React.ReactNode;
  title: string;
  subtitle?: string;
  /** The count of the group, next to its name. */
  pill: React.ReactNode;
  sticky: StickyState;
}

/** The band of a group: chevron, mark, name, a line of detail and its count. No actions. */
function GroupRow({ detail, open, onToggle, controls, toggleLabel, mark, title, subtitle, pill, sticky }: GroupRowProps) {
  return (
    <TableRow className={GROUP_ROW_CLASS} data-state={open ? "open" : "closed"} onClick={onToggle}>
      <TableCell colSpan={GROUP_SPAN} className="relative px-3 py-3">
        {open && <span aria-hidden="true" className={cn(RAIL_CLASS, "bg-brand")} />}
        <div className="flex items-center gap-2">
          <GroupToggle open={open} controls={controls} label={toggleLabel} onToggle={onToggle} />
          {mark}
          <div className="min-w-0 flex-1">
            {/* The pill drops under the name when both do not fit, so a long name is not cut for it. */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="max-w-full truncate font-semibold text-zinc-900 dark:text-white" title={title}>
                {title}
              </span>
              {pill}
            </div>
            {subtitle && (
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400" title={subtitle}>
                {subtitle}
              </p>
            )}
          </div>
          {detail && (
            <Link
              href={detail.href}
              aria-label={detail.label}
              title="Ver detalle"
              // The row toggles on click; the link goes to the page and must not toggle the group.
              onClick={(event) => event.stopPropagation()}
              className={cn(
                "flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-brand-dark dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-brand-lighter",
                FOCUS_RING_CLASS
              )}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </TableCell>
      <TableCell className={cn(ACTIONS_CELL_CLASS, stickyCellClass(sticky, GROUP_STICKY_FILL))} />
    </TableRow>
  );
}

interface RowContext extends UserRowHandlers {
  sticky: StickyState;
  plans: Plan[];
  currentUserId?: string | null;
}

interface EstablishmentGroupRowsProps extends RowContext {
  group: MemberGroup;
  open: boolean;
  onToggle: () => void;
}

/** An establishment: its group row and, while open, its members with the owner first. */
function EstablishmentGroupRows({ group, open, onToggle, ...context }: EstablishmentGroupRowsProps) {
  const { establishment, owner, members, totalMembers } = group;
  const ownerName = owner ? getUserDisplayName(owner) : null;
  const shown = members.length;
  const count = shown === totalMembers ? pluralizePeople(shown) : `${shown} de ${pluralizePeople(totalMembers)}`;
  const controls = members.map(({ member }) => memberRowId(group.key, member.id)).join(" ");

  return (
    <>
      <GroupRow
        detail={{ href: establishmentDetailPath(establishment.id), label: `Ver detalle de ${establishment.name}` }}
        open={open}
        onToggle={onToggle}
        controls={controls}
        toggleLabel={`Usuarios de ${establishment.name}`}
        mark={<EstablishmentMark />}
        title={establishment.name}
        subtitle={joinParts(establishment.city, ownerName)}
        pill={<BrandChip className="shrink-0 whitespace-nowrap">{count}</BrandChip>}
        sticky={context.sticky}
      />
      {open &&
        members.map((entry, index) => (
          <MemberRow
            key={entry.member.id}
            entry={entry}
            groupKey={group.key}
            isLast={index === members.length - 1}
            {...context}
          />
        ))}
    </>
  );
}

interface MemberRowProps extends RowContext {
  entry: MemberEntry;
  groupKey: string;
  isLast: boolean;
}

/** One member of an establishment: the owner (with their plan) or a staff account. */
function MemberRow({ entry, groupKey, isLast, ...context }: MemberRowProps) {
  const { member, establishmentsCount } = entry;
  const user = React.useMemo(() => memberToAdminUser(member), [member]);
  const subscription = memberPlanToSubscription(member.plan);
  const severalEstablishments = member.isOwner && establishmentsCount > 1;

  const badges = member.isOwner ? (
    severalEstablishments ? (
      <BrandChip icon={Building2} title={MULTI_OWNER_HINT} className="ml-2 whitespace-nowrap align-middle">
        Dueño de {establishmentsCount} establecimientos
      </BrandChip>
    ) : (
      <BrandChip className="ml-2 whitespace-nowrap align-middle">Dueño</BrandChip>
    )
  ) : null;

  return (
    <UserRow
      id={memberRowId(groupKey, member.id)}
      user={user}
      badges={badges}
      title={severalEstablishments ? MULTI_OWNER_HINT : undefined}
      // Only an owner has a plan, and it is the one that came with the establishment.
      subscription={member.isOwner ? subscription : undefined}
      ownedEstablishments={establishmentsCount}
      isLast={isLast}
      {...context}
    />
  );
}

interface UserRowProps extends RowContext {
  id: string;
  user: AdminUser;
  badges?: React.ReactNode;
  /** The tooltip of the whole row. */
  title?: string;
  /** The plan of an owner; the cell stays empty (and there is no plan action) without it. */
  subscription?: SubscriptionSummary;
  ownedEstablishments: number;
  isLast: boolean;
}

/** A row nested under a group: the same cells and actions as a row of the flat list, indented under the rail. */
function UserRow({
  id,
  user,
  badges,
  title,
  subscription,
  ownedEstablishments,
  isLast,
  sticky,
  plans,
  currentUserId,
  onEdit,
  onDelete,
  onChangeRole,
}: UserRowProps) {
  const name = `${user.firstName} ${user.lastName}`;

  return (
    <TableRow id={id} title={title} className={ROW_CLASS}>
      <TableCell className="relative py-3 pl-12 pr-3 text-zinc-700 dark:text-zinc-300">
        <span aria-hidden="true" className={cn(RAIL_CLASS, "bg-brand/40")} />
        <span
          aria-hidden="true"
          className={cn(GUIDE_LINE_CLASS, "left-[25px] top-0 w-px", isLast ? "h-1/2" : "h-full")}
        />
        <span aria-hidden="true" className={cn(GUIDE_LINE_CLASS, "left-[25px] top-1/2 h-px w-5")} />
        <UserIdentity user={user} badges={badges} />
      </TableCell>
      <TableCell className="px-3 text-zinc-700 dark:text-zinc-300">
        <UserRoles user={user} currentUserId={currentUserId} onChangeRole={onChangeRole} />
      </TableCell>
      <TableCell className="px-3 text-zinc-700 dark:text-zinc-300">
        {subscription ? <PlanCell subscription={subscription} /> : <NoValue />}
      </TableCell>
      <TableCell className="px-3 text-zinc-700 dark:text-zinc-300">
        <AccountStatusPill user={user} />
      </TableCell>
      <TableCell className={cn("px-3", stickyCellClass(sticky, STICKY_CELL_FILL))}>
        <div className="flex items-center gap-1">
          {subscription && <ChangePlanDialog user={user} plans={plans} subscription={subscription} />}
          <RowActionButton label={`Editar a ${name}`} icon={Pencil} tone="edit" onClick={() => onEdit(user)} />
          <RowActionButton
            label={`Eliminar a ${name}`}
            icon={Trash2}
            tone="danger"
            onClick={() => onDelete(user, ownedEstablishments)}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

interface UnassignedGroupRowsProps extends RowContext {
  data: UnassignedGroupData;
  open: boolean;
  onToggle: () => void;
}

/** "Sin establecimiento": always the last group, with the accounts that belong to none, paged by the server. */
function UnassignedGroupRows({ data, open, onToggle, ...context }: UnassignedGroupRowsProps) {
  const controls = data.users.map((user) => memberRowId(UNASSIGNED_GROUP_KEY, user.id)).join(" ");

  const pill = data.isLoading ? (
    <Skeleton className="h-5 w-16 rounded-full" />
  ) : data.isError ? (
    <StatusPill tone="danger" className="shrink-0">
      No se pudo cargar
    </StatusPill>
  ) : (
    <BrandChip className="shrink-0 whitespace-nowrap">{pluralizeAccounts(data.total)}</BrandChip>
  );

  return (
    <>
      <GroupRow
        open={open}
        onToggle={onToggle}
        controls={controls}
        toggleLabel="Usuarios sin establecimiento"
        mark={
          <InitialsAvatar className="from-zinc-400 to-zinc-500 dark:from-zinc-600 dark:to-zinc-500">
            <UserX className="h-4 w-4" />
          </InitialsAvatar>
        }
        title="Sin establecimiento"
        subtitle="Clientes, superadministradores, personal desactivado y dueños que todavía no crearon uno"
        pill={pill}
        sticky={context.sticky}
      />
      {open &&
        (data.isLoading ? (
          Array.from({ length: SKELETON_USERS }, (_, row) => (
            <TableRow key={`skeleton-${row}`} className={ROW_CLASS} aria-hidden="true">
              <TableCell colSpan={GROUP_SPAN} className="py-3 pl-12 pr-3">
                <Skeleton className="h-4 w-full max-w-[180px]" />
              </TableCell>
              <TableCell className={ACTIONS_CELL_CLASS} />
            </TableRow>
          ))
        ) : data.isError ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={COLUMN_COUNT} className="p-0">
              <ErrorState
                message="No se pudieron cargar los usuarios sin establecimiento."
                onRetry={data.onRetry}
                className="py-6"
              />
            </TableCell>
          </TableRow>
        ) : data.users.length === 0 ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={COLUMN_COUNT} className="px-3 py-4 pl-12 text-sm text-zinc-500 dark:text-zinc-400">
              {data.emptyMessage}
            </TableCell>
          </TableRow>
        ) : (
          data.users.map((user, index) => (
            <UserRow
              key={user.id}
              id={memberRowId(UNASSIGNED_GROUP_KEY, user.id)}
              user={user}
              ownedEstablishments={0}
              isLast={index === data.users.length - 1}
              {...context}
            />
          ))
        ))}
    </>
  );
}
