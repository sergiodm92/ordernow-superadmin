"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { GlassCard } from "@/components/common/GlassCard";
import { PageHeader } from "@/components/common/PageHeader";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { ChangeRoleDialog } from "@/modules/admin/components/users/ChangeRoleDialog";
import { CreateUserDialog } from "@/modules/admin/components/users/CreateUserDialog";
import { DeleteUserDialog } from "@/modules/admin/components/users/DeleteUserDialog";
import { EditUserDialog } from "@/modules/admin/components/users/EditUserDialog";
import { UsersByEstablishmentView } from "@/modules/admin/components/users/UsersByEstablishmentView";
import { UsersListView } from "@/modules/admin/components/users/UsersListView";
import { UsersViewSwitch, type UsersView } from "@/modules/admin/components/users/UsersViewSwitch";
import { useFetchRoles } from "@/modules/admin/hooks/useFetchRoles";
import { useRefreshUsers } from "@/modules/admin/hooks/useUsers";
import { useRolesStore } from "@/modules/admin/store/roles";
import { useAuthStore } from "@/modules/auth/store/auth";
import type { AdminUser } from "@/modules/admin/types/user";
import { USER_SEARCH_DEBOUNCE_MS } from "@/modules/admin/utils/usersPage";

export default function UsersPage() {
  // The accounts nested under their establishment, or one flat paged list.
  const [view, setView] = useState<UsersView>("grouped");
  // The search text and the role filter mean the same in both views, so they survive switching between them.
  const [searchText, setSearchText] = useState("");
  const [roleFilter, setRoleFilter] = useState("");

  // The last row picked is kept while its dialog fades out, so the dialog does not blank mid-animation.
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<AdminUser | null>(null);
  const [deletingOwned, setDeletingOwned] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [changingRole, setChangingRole] = useState<AdminUser | null>(null);
  const [changeRoleOpen, setChangeRoleOpen] = useState(false);

  // Nobody changes their own role: the backend answers 403, so the panel does not offer it.
  const currentUserId = useAuthStore((state) => state.user?.id);

  // Search runs on the server (GET /users/search) and over the loaded members: the text is used after the typing pauses.
  const query = useDebouncedValue(searchText.trim(), USER_SEARCH_DEBOUNCE_MS);

  useFetchRoles();
  const roles = useRolesStore((state) => state.roles);

  // An account was created, edited or deleted: every list of the page (flat, grouped, unassigned) refreshes.
  const refreshUsers = useRefreshUsers();

  const handlers = {
    onEdit: (user: AdminUser) => {
      setEditing(user);
      setEditOpen(true);
    },
    onDelete: (user: AdminUser, ownedEstablishments: number) => {
      setDeleting(user);
      setDeletingOwned(ownedEstablishments);
      setDeleteOpen(true);
    },
    onChangeRole: (user: AdminUser) => {
      setChangingRole(user);
      setChangeRoleOpen(true);
    },
  };

  const viewProps = {
    viewSwitch: <UsersViewSwitch value={view} onChange={setView} />,
    searchText,
    query,
    onSearchChange: setSearchText,
    roleFilter,
    onRoleFilterChange: setRoleFilter,
    roles,
    currentUserId,
    ...handlers,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usuarios"
        subtitle="Todas las cuentas de la plataforma: crea, edita, cambia el plan o elimina."
        icon={Users}
        actions={<CreateUserDialog roles={roles} onUserCreated={() => refreshUsers()} />}
      />

      <GlassCard>
        <CardContent className="space-y-4 p-6">
          {view === "grouped" ? <UsersByEstablishmentView {...viewProps} /> : <UsersListView {...viewProps} />}
        </CardContent>
      </GlassCard>

      <ChangeRoleDialog user={changingRole} open={changeRoleOpen} onOpenChange={setChangeRoleOpen} />
      <EditUserDialog user={editing} open={editOpen} onOpenChange={setEditOpen} onSuccess={() => refreshUsers()} />
      <DeleteUserDialog
        user={deleting}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onSuccess={() => refreshUsers()}
        ownedEstablishments={deleting ? deletingOwned : 0}
      />
    </div>
  );
}
