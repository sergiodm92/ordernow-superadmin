"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Trash2, Users } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { DataTable, RowActionButton, type DataTableColumn } from "@/components/common/DataTable";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar } from "@/components/common/FilterBar";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { StatusPill, type StatusPillTone } from "@/components/common/StatusPill";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { ChangeRoleDialog } from "@/modules/admin/components/users/ChangeRoleDialog";
import { CreateUserDialog } from "@/modules/admin/components/users/CreateUserDialog";
import { ChangePlanDialog } from "@/modules/admin/components/users/ChangePlanDialog";
import { DeleteUserDialog } from "@/modules/admin/components/users/DeleteUserDialog";
import { EditUserDialog } from "@/modules/admin/components/users/EditUserDialog";
import { UserRoles } from "@/modules/admin/components/users/UserRoles";
import { useEstablishments } from "@/modules/admin/hooks/useEstablishments";
import { useFetchRoles } from "@/modules/admin/hooks/useFetchRoles";
import { usePlans } from "@/modules/admin/hooks/usePlans";
import { useUsersPage } from "@/modules/admin/hooks/useUsers";
import { useUserSubscriptions } from "@/modules/admin/hooks/useUserSubscriptions";
import { useRolesStore } from "@/modules/admin/store/roles";
import { useAuthStore } from "@/modules/auth/store/auth";
import { MAX_USER_SEARCH_LENGTH } from "@/modules/admin/services/userService";
import type { IEstablishment } from "@/modules/admin/types/establishment";
import type { AdminUser } from "@/modules/admin/types/user";
import { providerLabel, statusLabel } from "@/modules/admin/utils/subscriptionLabels";

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;
const OWNERS_ONLY = "owners";

/** The state of the account, from what the backend reports (the worst one wins). */
const accountStatus = (user: AdminUser): { tone: StatusPillTone; label: string } => {
  if (user.accountLocked) return { tone: "danger", label: "Bloqueado" };
  if (user.accountEnabled === false) return { tone: "neutral", label: "Deshabilitado" };
  if (!user.isEmailVerified) return { tone: "warning", label: "Email sin verificar" };
  return { tone: "success", label: "Verificado" };
};

export default function UsersPage() {
  const [page, setPage] = useState(0);
  const [searchText, setSearchText] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");

  // The last row picked is kept while its dialog fades out, so the dialog does not blank mid-animation.
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<AdminUser | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [changingRole, setChangingRole] = useState<AdminUser | null>(null);
  const [changeRoleOpen, setChangeRoleOpen] = useState(false);

  // Nobody changes their own role: the backend answers 403, so the panel does not offer it.
  const currentUserId = useAuthStore((state) => state.user?.id);

  // Search runs on the server (GET /users/search): the text is sent after the typing pauses.
  const query = useDebouncedValue(searchText.trim(), SEARCH_DEBOUNCE_MS);
  const { data, isPending, isError, isPlaceholderData, refetch } = useUsersPage({ page, size: PAGE_SIZE, query });
  const users = useMemo(() => data?.data ?? [], [data]);
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  // Deleting the last user of the last page leaves the pager past the end: step back to the last page.
  useEffect(() => {
    if (!isPlaceholderData && data && page > 0 && page >= totalPages) setPage(Math.max(totalPages - 1, 0));
  }, [data, isPlaceholderData, page, totalPages]);

  useFetchRoles();
  const roles = useRolesStore((state) => state.roles);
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

  // The plan belongs to the owner and limits everyone who works in their establishments, so it is
  // shown (and changed) on the owners only.
  const { plans } = usePlans();
  const assignablePlans = useMemo(() => plans.filter((plan) => plan.active !== false), [plans]);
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
    setSearchText(value);
    setPage(0);
  };

  const clearFilters = () => {
    setSearchText("");
    setRoleFilter("");
    setOwnerFilter("");
    setPage(0);
  };

  const renderPlan = (user: AdminUser) => {
    if (!ownedEstablishments.has(user.id)) return <span className="text-zinc-500 dark:text-zinc-400">—</span>;
    if (subscriptionsFailed) return <span className="text-xs text-red-600 dark:text-red-400">No se pudo cargar</span>;
    if (loadingSubscriptions) return <span className="text-zinc-500 dark:text-zinc-400">…</span>;

    const subscription = subscriptions.get(user.id);
    if (!subscription) return <StatusPill tone="neutral">{freePlanName}</StatusPill>;

    const detail =
      subscription.status !== "ACTIVE"
        ? statusLabel(subscription.status)
        : subscription.paymentProvider
          ? providerLabel(subscription.paymentProvider)
          : subscription.plan.planType !== "FREE"
            ? "Sin cobro"
            : null;
    const tone: StatusPillTone =
      subscription.status !== "ACTIVE" ? "warning" : subscription.plan.planType === "FREE" ? "neutral" : "info";

    return (
      <div className="flex flex-col items-start gap-1">
        <StatusPill tone={tone}>{subscription.plan.displayName}</StatusPill>
        {detail && <span className="text-xs text-zinc-500 dark:text-zinc-400">{detail}</span>}
      </div>
    );
  };

  const columns: DataTableColumn<AdminUser>[] = [
    {
      key: "user",
      label: "Usuario",
      render: (user) => (
        // The full id is one hover away (it used to be a column of its own, which pushed the actions off screen).
        <div title={`ID: ${user.id}`}>
          <p className="font-medium text-zinc-900 dark:text-white">
            {user.firstName} {user.lastName}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            <BreakableEmail email={user.email} />
          </p>
        </div>
      ),
    },
    {
      key: "roles",
      label: "Roles",
      render: (user) => (
        <UserRoles
          user={user}
          currentUserId={currentUserId}
          onChangeRole={(target) => {
            setChangingRole(target);
            setChangeRoleOpen(true);
          }}
        />
      ),
    },
    {
      key: "establishment",
      label: "Establecimiento",
      render: (user) => {
        const owned = ownedEstablishments.get(user.id);
        return owned ? (
          owned.map((establishment) => establishment.name).join(", ")
        ) : (
          <span className="text-zinc-500 dark:text-zinc-400">—</span>
        );
      },
    },
    { key: "plan", label: "Plan", render: renderPlan },
    {
      key: "status",
      label: "Estado",
      render: (user) => {
        const { tone, label } = accountStatus(user);
        return <StatusPill tone={tone}>{label}</StatusPill>;
      },
    },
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
    <div className="space-y-6">
      <PageHeader
        title="Usuarios"
        subtitle="Todas las cuentas de la plataforma: crea, edita, cambia el plan o elimina."
        icon={Users}
        actions={<CreateUserDialog roles={roles} onUserCreated={() => refetch()} />}
      />

      <GlassCard>
        <CardContent className="space-y-4 p-6">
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
                onChange: setRoleFilter,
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
                    {ownedEstablishments.has(user.id) && !loadingSubscriptions && !subscriptionsFailed && (
                      <ChangePlanDialog user={user} plans={assignablePlans} subscription={subscriptions.get(user.id)} />
                    )}
                    <RowActionButton
                      label={`Editar a ${user.firstName} ${user.lastName}`}
                      icon={Pencil}
                      tone="edit"
                      onClick={() => {
                        setEditing(user);
                        setEditOpen(true);
                      }}
                    />
                    <RowActionButton
                      label={`Eliminar a ${user.firstName} ${user.lastName}`}
                      icon={Trash2}
                      tone="danger"
                      onClick={() => {
                        setDeleting(user);
                        setDeleteOpen(true);
                      }}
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
        </CardContent>
      </GlassCard>

      <ChangeRoleDialog user={changingRole} open={changeRoleOpen} onOpenChange={setChangeRoleOpen} />
      <EditUserDialog user={editing} open={editOpen} onOpenChange={setEditOpen} onSuccess={() => refetch()} />
      <DeleteUserDialog
        user={deleting}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onSuccess={() => refetch()}
        ownedEstablishments={deleting ? (ownedEstablishments.get(deleting.id)?.length ?? 0) : 0}
      />
    </div>
  );
}
