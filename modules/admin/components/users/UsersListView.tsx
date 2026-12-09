"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pencil, Trash2, Users } from "lucide-react";
import { DataTable, RowActionButton, type DataTableColumn } from "@/components/common/DataTable";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar } from "@/components/common/FilterBar";
import { InlineNotice } from "@/components/common/InlineNotice";
import { Pager } from "@/components/common/Pager";
import { StatusPill } from "@/components/common/StatusPill";
import { useEstablishments } from "../../hooks/useEstablishments";
import { usePlans } from "../../hooks/usePlans";
import { useUsersPage } from "../../hooks/useUsers";
import { useUserSubscriptions } from "../../hooks/useUserSubscriptions";
import { MAX_USER_SEARCH_LENGTH } from "../../services/userService";
import type { IEstablishment } from "../../types/establishment";
import type { Role } from "../../types/role";
import type { AdminUser } from "../../types/user";
import { USERS_PAGE_SIZE } from "../../utils/usersPage";
import { RemoveAssignedPlanDialog } from "./RemoveAssignedPlanDialog";
import { AccountStatusPill, NoValue, PlanCell, UserIdentity, type UserRowHandlers } from "./userCells";
import { UserRoles } from "./UserRoles";

const OWNERS_ONLY = "owners";

interface UsersListViewProps extends UserRowHandlers {
  /** The "Por establecimiento | Lista" switch, drawn above the filters. */
  viewSwitch: ReactNode;
  /** What is typed in the search box (shared with the other view). */
  searchText: string;
  /** The same text once the typing paused: the one that goes to the server. */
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
 * "Lista": every account in one flat, paged table, searched on the server. The role and owner filters can
 * only narrow the page that is loaded, and the view says so.
 */
export function UsersListView({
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
}: UsersListViewProps) {
  const [page, setPage] = useState(0);
  const [ownerFilter, setOwnerFilter] = useState("");

  // Search runs on the server (GET /users/search): the text is sent after the typing pauses.
  const { data, isPending, isError, isPlaceholderData, refetch } = useUsersPage({
    page,
    size: USERS_PAGE_SIZE,
    query,
  });
  const users = useMemo(() => data?.data ?? [], [data]);
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / USERS_PAGE_SIZE);

  // Deleting the last user of the last page leaves the pager past the end: step back to the last page.
  useEffect(() => {
    if (!isPlaceholderData && data && page > 0 && page >= totalPages) setPage(Math.max(totalPages - 1, 0));
  }, [data, isPlaceholderData, page, totalPages]);

  const { establishments, fetchEstablishments } = useEstablishments();

  useEffect(() => {
    fetchEstablishments();
  }, [fetchEstablishments]);

  // GET /users/all doesn't say who owns what: an owner is whoever an establishment names as its
  // userOwnerId. The super admin gets every establishment, so this set is complete.
  const ownedEstablishments = useMemo(() => {
    const byOwner = new Map<string, IEstablishment[]>();
    for (const establishment of establishments) {
      const owned = byOwner.get(establishment.userOwnerId) ?? [];
      owned.push(establishment);
      byOwner.set(establishment.userOwnerId, owned);
    }
    return byOwner;
  }, [establishments]);

  // The plan an owner holds (a subscription billed by a provider, or one assigned to them before plans became
  // per restaurant) is shown, and taken back, on the owners only.
  const { plans } = usePlans();
  const ownerIds = useMemo(
    () => users.filter((user) => ownedEstablishments.has(user.id)).map((user) => user.id),
    [users, ownedEstablishments],
  );
  const { subscriptions, isLoading: loadingSubscriptions, isError: subscriptionsFailed } = useUserSubscriptions(ownerIds);

  // An owner that is not in the answer has no stored subscription: the implicit FREE plan.
  const freePlanName = plans.find((plan) => plan.planType === "FREE")?.displayName ?? "FREE";

  // The backend can only search by text. The role and owner filters narrow the page that is loaded.
  const pageFilterActive = roleFilter !== "" || ownerFilter !== "";
  const visibleUsers = useMemo(
    () =>
      users.filter((user) => {
        const roleMatch = roleFilter === "" || user.roles.some((role) => role.name === roleFilter);
        const ownerMatch = ownerFilter !== OWNERS_ONLY || ownedEstablishments.has(user.id);
        return roleMatch && ownerMatch;
      }),
    [users, roleFilter, ownerFilter, ownedEstablishments],
  );

  const handleSearchChange = (value: string) => {
    onSearchChange(value);
    setPage(0);
  };

  const clearFilters = () => {
    onSearchChange("");
    onRoleFilterChange("");
    setOwnerFilter("");
    setPage(0);
  };

  const renderPlan = (user: AdminUser) => {
    if (!ownedEstablishments.has(user.id)) return <NoValue />;
    if (subscriptionsFailed) return <span className="text-xs text-red-600 dark:text-red-400">No se pudo cargar</span>;
    if (loadingSubscriptions) return <span className="text-zinc-500 dark:text-zinc-400">…</span>;

    const subscription = subscriptions.get(user.id);
    if (!subscription) return <StatusPill tone="neutral">{freePlanName}</StatusPill>;

    return <PlanCell subscription={subscription} />;
  };

  const columns: DataTableColumn<AdminUser>[] = [
    { key: "user", label: "Usuario", render: (user) => <UserIdentity user={user} /> },
    {
      key: "roles",
      label: "Roles",
      render: (user) => <UserRoles user={user} currentUserId={currentUserId} onChangeRole={onChangeRole} />,
    },
    {
      key: "establishment",
      label: "Establecimiento",
      render: (user) => {
        const owned = ownedEstablishments.get(user.id);
        return owned ? owned.map((establishment) => establishment.name).join(", ") : <NoValue />;
      },
    },
    { key: "plan", label: "Plan", render: renderPlan },
    { key: "status", label: "Estado", render: (user) => <AccountStatusPill user={user} /> },
  ];

  const hasSearch = query !== "";
  const emptyState = (
    <EmptyState
      icon={Users}
      title={hasSearch ? "Sin resultados" : pageFilterActive ? "Sin coincidencias en esta página" : "Sin usuarios"}
      message={
        hasSearch
          ? `Ningún usuario coincide con «${query}».`
          : pageFilterActive
            ? "Ningún usuario de esta página cumple con los filtros."
            : "Todavía no hay usuarios registrados."
      }
    />
  );

  return (
    <>
      <div>{viewSwitch}</div>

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
            key: "owner",
            label: "Filtrar por dueños",
            value: ownerFilter,
            onChange: setOwnerFilter,
            allLabel: "Todos los usuarios",
            options: [{ value: OWNERS_ONLY, label: "Solo dueños" }],
          },
        ]}
        onClear={clearFilters}
      />

      {pageFilterActive && (
        <InlineNotice tone="info">
          Los filtros de rol y de dueños se aplican solo a los usuarios de esta página. La búsqueda por texto sí
          recorre todos los usuarios.
        </InlineNotice>
      )}

      {isError ? (
        <ErrorState message="No se pudieron cargar los usuarios." onRetry={() => refetch()} />
      ) : (
        <>
          <DataTable
            data={visibleUsers}
            columns={columns}
            rowKey={(user) => user.id}
            isLoading={isPending}
            emptyState={emptyState}
            actionsLabel="Acciones"
            actions={(user) => (
              <>
                {!loadingSubscriptions && !subscriptionsFailed && (
                  <RemoveAssignedPlanDialog
                    userId={user.id}
                    name={`${user.firstName} ${user.lastName}`.trim()}
                    subscription={subscriptions.get(user.id)}
                  />
                )}
                <RowActionButton
                  label={`Editar a ${user.firstName} ${user.lastName}`}
                  icon={Pencil}
                  tone="edit"
                  onClick={() => onEdit(user)}
                />
                <RowActionButton
                  label={`Eliminar a ${user.firstName} ${user.lastName}`}
                  icon={Trash2}
                  tone="danger"
                  onClick={() => onDelete(user, ownedEstablishments.get(user.id)?.length ?? 0)}
                />
              </>
            )}
          />
          {total > 0 && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {total} {total === 1 ? "usuario" : "usuarios"}
              {hasSearch ? ` para «${query}»` : " en total"}
            </p>
          )}
          <Pager page={page} totalPages={totalPages} onPageChange={setPage} disabled={isPlaceholderData} className="mt-0" />
        </>
      )}
    </>
  );
}
