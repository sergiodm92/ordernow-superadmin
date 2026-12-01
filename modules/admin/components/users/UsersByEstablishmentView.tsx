"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Building2, ChevronsDownUp, ChevronsUpDown, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/EmptyState";
import { FilterBar } from "@/components/common/FilterBar";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useEstablishmentsOverviewWithMembers } from "../../hooks/useEstablishmentsOverview";
import { usePlans } from "../../hooks/usePlans";
import { useUsersPage } from "../../hooks/useUsers";
import { MAX_USER_SEARCH_LENGTH } from "../../services/userService";
import type { Role } from "../../types/role";
import { ACCOUNT_STATUS_OPTIONS, type AccountStatusKey } from "../../utils/accountStatus";
import {
  NO_OPEN_GROUPS,
  UNASSIGNED_GROUP_KEY,
  buildMemberGroups,
  collapseGroups,
  expandGroups,
  filterMemberGroups,
  isGroupOpen,
  matchesRoleAndStatus,
  toggleGroup,
  type OpenGroups,
} from "../../utils/establishmentMembers";
import { USERS_PAGE_SIZE } from "../../utils/usersPage";
import { GroupedUsersTable, type UnassignedGroupData } from "./GroupedUsersTable";
import type { UserRowHandlers } from "./userCells";

interface UsersByEstablishmentViewProps extends UserRowHandlers {
  /** The "Por establecimiento | Lista" switch: it shares the toolbar row with "Expandir todo" and "Contraer todo". */
  viewSwitch: ReactNode;
  /** What is typed in the search box (shared with the other view). */
  searchText: string;
  /** The same text once the typing paused: it filters the members and goes to the server for the unassigned. */
  query: string;
  onSearchChange: (value: string) => void;
  roleFilter: string;
  onRoleFilterChange: (value: string) => void;
  /** The roles the filter offers. */
  roles: Role[];
  /** Id of the logged-in user: nobody changes their own role. */
  currentUserId?: string | null;
}

/**
 * "Por establecimiento": the accounts nested under the establishment they belong to, all of them loaded at
 * once from the overview (so the search and the role and state filters see every member), plus a last group
 * with the accounts that belong to none, paged and searched by the server.
 */
export function UsersByEstablishmentView({
  viewSwitch,
  searchText,
  query,
  onSearchChange,
  roleFilter,
  onRoleFilterChange,
  roles,
  currentUserId,
  onEdit,
  onDelete,
  onChangeRole,
}: UsersByEstablishmentViewProps) {
  const [statusFilter, setStatusFilter] = useState<AccountStatusKey | "">("");
  const [unassignedPage, setUnassignedPage] = useState(0);
  const [open, setOpen] = useState<OpenGroups>(NO_OPEN_GROUPS);

  // Each list has its own query, so one failing leaves the other on screen.
  const overview = useEstablishmentsOverviewWithMembers();
  const unassignedQuery = useUsersPage({ page: unassignedPage, size: USERS_PAGE_SIZE, query, unassigned: true });

  const { plans } = usePlans();
  const assignablePlans = useMemo(() => plans.filter((plan) => plan.active !== false), [plans]);

  const filters = useMemo(() => ({ query, role: roleFilter, status: statusFilter }), [query, roleFilter, statusFilter]);
  const allGroups = useMemo(() => buildMemberGroups(overview.data ?? []), [overview.data]);
  const groups = useMemo(() => filterMemberGroups(allGroups, filters), [allGroups, filters]);

  const unassignedUsers = useMemo(
    () => (unassignedQuery.data?.data ?? []).filter((user) => matchesRoleAndStatus(user, filters)),
    [unassignedQuery.data, filters]
  );
  const unassignedTotal = unassignedQuery.data?.total ?? 0;
  const unassignedPages = Math.ceil(unassignedTotal / USERS_PAGE_SIZE);

  // Deleting the last account of the last page leaves the pager past the end: step back to the last page.
  const { data: unassignedData, isPlaceholderData: unassignedPlaceholder } = unassignedQuery;
  useEffect(() => {
    if (!unassignedPlaceholder && unassignedData && unassignedPage > 0 && unassignedPage >= unassignedPages) {
      setUnassignedPage(Math.max(unassignedPages - 1, 0));
    }
  }, [unassignedData, unassignedPlaceholder, unassignedPage, unassignedPages]);

  // While a search is active the groups that have a match open on their own; the unassigned one only
  // when the server found something for it.
  const searching = query !== "";
  const autoExpands = (key: string) => searching && (key !== UNASSIGNED_GROUP_KEY || unassignedTotal > 0);

  // A search starts from "everything with a match is open": what was closed by hand during the last one is forgotten.
  const [wasSearching, setWasSearching] = useState(searching);
  if (wasSearching !== searching) {
    setWasSearching(searching);
    setOpen((previous) => ({ ...previous, collapsedWhileSearching: new Set() }));
  }

  const isOpen = (key: string) => isGroupOpen(key, open, autoExpands(key));
  const visibleKeys = [...groups.map((group) => group.key), UNASSIGNED_GROUP_KEY];
  const allOpen = visibleKeys.every(isOpen);
  const noneOpen = visibleKeys.every((key) => !isOpen(key));

  const handleSearchChange = (value: string) => {
    onSearchChange(value);
    setUnassignedPage(0);
  };

  const clearFilters = () => {
    onSearchChange("");
    onRoleFilterChange("");
    setStatusFilter("");
    setUnassignedPage(0);
  };

  const narrowed = roleFilter !== "" || statusFilter !== "";
  // The role and state filters see every member, but only the page of the unassigned group that is loaded.
  const partialFilter = narrowed && unassignedPages > 1;

  const emptyState =
    allGroups.length === 0 ? (
      <EmptyState
        icon={Building2}
        title="Sin establecimientos"
        message="Todavía no hay establecimientos creados."
        className="py-6"
      />
    ) : (
      <EmptyState
        icon={SearchX}
        title="Sin resultados"
        message="Ningún usuario de los establecimientos coincide con la búsqueda o los filtros."
        className="py-6"
      />
    );

  const unassigned: UnassignedGroupData = {
    users: unassignedUsers,
    total: unassignedTotal,
    isLoading: unassignedQuery.isPending,
    isError: unassignedQuery.isError,
    onRetry: () => unassignedQuery.refetch(),
    page: unassignedPage,
    totalPages: unassignedPages,
    onPageChange: setUnassignedPage,
    pagerDisabled: unassignedQuery.isPlaceholderData,
    emptyMessage:
      query !== ""
        ? `Ninguna cuenta sin establecimiento coincide con «${query}».`
        : narrowed
          ? "Ninguna cuenta de esta página cumple con los filtros."
          : "Todas las cuentas pertenecen a un establecimiento.",
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {viewSwitch}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={allOpen}
            onClick={() => setOpen((previous) => expandGroups(previous, visibleKeys))}
          >
            <ChevronsUpDown className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Expandir todo
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={noneOpen}
            onClick={() => setOpen((previous) => collapseGroups(previous, visibleKeys))}
          >
            <ChevronsDownUp className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Contraer todo
          </Button>
        </div>
      </div>

      <FilterBar
        searchValue={searchText}
        onSearchChange={handleSearchChange}
        searchPlaceholder="Buscar por nombre o email"
        searchMaxLength={MAX_USER_SEARCH_LENGTH}
        filters={[
          {
            key: "role",
            label: "Filtrar por rol",
            value: roleFilter,
            onChange: onRoleFilterChange,
            allLabel: "Todos los roles",
            options: roles.map((role) => ({ value: role.name, label: role.name })),
          },
          {
            key: "status",
            label: "Filtrar por estado",
            value: statusFilter,
            onChange: (value) => setStatusFilter(value as AccountStatusKey | ""),
            allLabel: "Todos los estados",
            options: ACCOUNT_STATUS_OPTIONS.map((option) => ({ ...option })),
          },
        ]}
        onClear={clearFilters}
      />

      {partialFilter && (
        <InlineNotice tone="info">
          Los filtros de rol y de estado recorren todos los establecimientos, pero en «Sin establecimiento» se aplican
          solo a la página que se está viendo. La búsqueda por texto sí recorre todas las cuentas.
        </InlineNotice>
      )}

      <GroupedUsersTable
        groups={groups}
        isLoading={overview.isPending}
        isError={overview.isError}
        onRetry={() => overview.refetch()}
        emptyState={emptyState}
        isOpen={isOpen}
        onToggleGroup={(key) => setOpen((previous) => toggleGroup(previous, key, autoExpands(key)))}
        unassigned={unassigned}
        plans={assignablePlans}
        currentUserId={currentUserId}
        onEdit={onEdit}
        onDelete={onDelete}
        onChangeRole={onChangeRole}
      />
    </>
  );
}
