"use client";

import { useState } from "react";
import { Lock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import {
  PermissionDialog,
  type PermissionFormValues,
} from "@/modules/admin/components/permissions/PermissionDialog";
import { PermissionsTable } from "@/modules/admin/components/permissions/PermissionsTable";
import { usePermissions } from "@/modules/admin/hooks/usePermissions";
import type { PermissionDTO } from "@/modules/admin/types/permission";

export default function PermissionsPage() {
  const { permissions, isLoading, isError, refetch, createPermission, updatePermission, deletePermission } =
    usePermissions();

  // The last row picked is kept while its dialog fades out, so the dialog does not blank mid-animation.
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PermissionDTO | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toDelete, setToDelete] = useState<PermissionDTO | null>(null);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (permission: PermissionDTO) => {
    setEditing(permission);
    setFormOpen(true);
  };

  const openDelete = (permission: PermissionDTO) => {
    setToDelete(permission);
    setDeleteOpen(true);
  };

  const handleSubmit = async (values: PermissionFormValues) => {
    if (editing) {
      await updatePermission.mutateAsync({ id: editing.id, ...values });
    } else {
      await createPermission.mutateAsync(values);
    }
  };

  const handleConfirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deletePermission.mutateAsync(toDelete.id);
    } catch {
      return; // the hook already toasted the reason: the dialog stays open
    }
    setDeleteOpen(false);
  };

  const createButton = (
    <Button variant="brand" onClick={openCreate}>
      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
      Nuevo permiso
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Permisos"
        subtitle="Las acciones que los roles pueden otorgar. Un cambio vale para todos los establecimientos."
        icon={Lock}
        actions={createButton}
      />

      <GlassCard>
        <CardContent className="p-6">
          {isError ? (
            <ErrorState message="No se pudieron cargar los permisos." onRetry={() => refetch()} />
          ) : (
            <PermissionsTable
              permissions={permissions}
              isLoading={isLoading}
              onEdit={openEdit}
              onDelete={openDelete}
              emptyAction={createButton}
            />
          )}
        </CardContent>
      </GlassCard>

      <PermissionDialog open={formOpen} onOpenChange={setFormOpen} permission={editing} onSubmit={handleSubmit} />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar permiso"
        description={`Se eliminará el permiso ${toDelete?.name ?? ""}. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        isLoading={deletePermission.isPending}
        onConfirm={handleConfirmDelete}
      >
        <InlineNotice tone="warning">
          El backend no deja eliminar un permiso mientras algún rol lo otorgue: quítaselo primero a esos roles desde
          Roles.
        </InlineNotice>
      </ConfirmDialog>
    </div>
  );
}
