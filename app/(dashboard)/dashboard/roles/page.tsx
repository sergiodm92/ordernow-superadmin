"use client";

import { useState } from "react";
import { Plus, UserCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import { RoleDialog } from "@/modules/admin/components/roles/RoleDialog";
import { RolesTable } from "@/modules/admin/components/roles/RolesTable";
import { useRoles } from "@/modules/admin/hooks/useRoles";
import type { Role } from "@/modules/admin/types/role";
import {
  type RoleFormValues,
  buildCreateRolePayload,
  buildUpdateRolePayload,
} from "@/modules/admin/validations/roleValidation";

export default function RolesPage() {
  const { roles, isLoading, isError, refetch, createRole, updateRole, deleteRole } = useRoles();

  // The last row picked is kept while its dialog fades out, so the dialog does not blank mid-animation.
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Role | null>(null);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (role: Role) => {
    setEditing(role);
    setFormOpen(true);
  };

  const openDelete = (role: Role) => {
    setToDelete(role);
    setDeleteOpen(true);
  };

  const handleSubmit = async (values: RoleFormValues) => {
    if (editing) {
      await updateRole.mutateAsync({ id: editing.id, ...buildUpdateRolePayload(values) });
    } else {
      await createRole.mutateAsync(buildCreateRolePayload(values));
    }
  };

  const handleConfirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteRole.mutateAsync(toDelete.id);
    } catch {
      return; // the hook already toasted the reason: the dialog stays open
    }
    setDeleteOpen(false);
  };

  const createButton = (
    <Button variant="brand" onClick={openCreate}>
      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
      Nuevo rol
    </Button>
  );

  const grantedPermissions = toDelete?.permissions.length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles"
        subtitle="Agrupan permisos y se asignan a los usuarios. Un cambio vale para todos los establecimientos."
        icon={UserCircle}
        actions={createButton}
      />

      <GlassCard>
        <CardContent className="p-6">
          {isError ? (
            <ErrorState message="No se pudieron cargar los roles." onRetry={() => refetch()} />
          ) : (
            <RolesTable
              roles={roles}
              isLoading={isLoading}
              onEdit={openEdit}
              onDelete={openDelete}
              emptyAction={createButton}
            />
          )}
        </CardContent>
      </GlassCard>

      <RoleDialog open={formOpen} onOpenChange={setFormOpen} role={editing} onSubmit={handleSubmit} />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar rol"
        description={`Se eliminará el rol ${toDelete?.name ?? ""}. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        isLoading={deleteRole.isPending}
        onConfirm={handleConfirmDelete}
      >
        {grantedPermissions > 0 ? (
          <InlineNotice tone="warning" role="alert">
            Este rol todavía otorga {grantedPermissions} {grantedPermissions === 1 ? "permiso" : "permisos"} y el
            backend no elimina un rol que los tenga. Edítalo, desmarca todos los permisos, guarda y vuelve a
            intentarlo.
          </InlineNotice>
        ) : (
          <InlineNotice tone="info">
            El backend tampoco elimina un rol que algún usuario tenga asignado.
          </InlineNotice>
        )}
      </ConfirmDialog>
    </div>
  );
}
