"use client";

import { useEffect, useState } from "react";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable, RowActionButton, type DataTableColumn } from "@/components/common/DataTable";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { PageHeader } from "@/components/common/PageHeader";
import { EstablishmentDialog } from "@/modules/admin/components/establishments/EstablishmentDialog";
import { useEstablishments } from "@/modules/admin/hooks/useEstablishments";
import type { IEstablishment } from "@/modules/admin/types/establishment";

/**
 * An address: at most two lines, then an ellipsis (the whole value is in the tooltip), so a long one
 * cannot stretch the row. The minimum width keeps a short one from wrapping into three narrow lines.
 */
function Address({ text }: { text: string | null | undefined }) {
  if (!text) return <>-</>;
  return (
    <span className="line-clamp-2 block min-w-[140px] max-w-[220px]" title={text}>
      {text}
    </span>
  );
}

export default function EstablishmentsPage() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedEstablishment, setSelectedEstablishment] = useState<IEstablishment | undefined>();
  const [mode, setMode] = useState<"create" | "edit">("create");

  // The last row picked is kept while the confirmation fades out, so its text does not blank mid-animation.
  const [toDelete, setToDelete] = useState<IEstablishment | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const { establishments, isLoading, isError, fetchEstablishments, createEstablishment, updateEstablishment, deleteEstablishment } =
    useEstablishments();

  useEffect(() => {
    fetchEstablishments();
  }, [fetchEstablishments]);

  const handleCreate = () => {
    setMode("create");
    setSelectedEstablishment(undefined);
    setIsOpen(true);
  };

  const handleEdit = (establishment: IEstablishment) => {
    setMode("edit");
    setSelectedEstablishment(establishment);
    setIsOpen(true);
  };

  const handleSubmit = async (data: Parameters<typeof createEstablishment>[0]) => {
    try {
      if (mode === "create") {
        await createEstablishment(data);
      } else if (selectedEstablishment) {
        // UpdateEstablishmentDto doesn't accept userOwnerId — the backend's
        // whitelist validation 400s if it's present, so strip it here.
        const { userOwnerId: _userOwnerId, ...updateData } = data;
        await updateEstablishment(selectedEstablishment.id, updateData);
      }
      setIsOpen(false);
    } catch {
      // The dialog stays open for a retry; the axios interceptor already toasted the backend's reason.
    }
  };

  const handleConfirmDelete = async () => {
    if (!toDelete) return;
    setIsDeleting(true);
    const deleted = await deleteEstablishment(toDelete.id);
    setIsDeleting(false);
    if (deleted) setDeleteOpen(false);
  };

  const columns: DataTableColumn<IEstablishment>[] = [
    {
      key: "name",
      label: "Nombre",
      render: (establishment) => (
        <span className="font-medium text-zinc-900 dark:text-white">{establishment.name}</span>
      ),
    },
    {
      key: "address",
      label: "Dirección",
      render: (establishment) => <Address text={establishment.address} />,
    },
    { key: "city", label: "Ciudad", className: "whitespace-nowrap" },
    { key: "phone", label: "Teléfono", className: "whitespace-nowrap" },
    {
      key: "email",
      label: "Email",
      render: (establishment) => (establishment.email ? <BreakableEmail email={establishment.email} /> : "-"),
    },
    {
      key: "userOwnerId",
      label: "Propietario",
      render: (establishment) =>
        establishment.userOwnerId ? (
          <span title={establishment.userOwnerId} className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
            {establishment.userOwnerId.slice(0, 8)}
          </span>
        ) : (
          <span className="text-zinc-500 dark:text-zinc-400">N/A</span>
        ),
    },
  ];

  const createButton = (
    <Button variant="brand" onClick={handleCreate}>
      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
      Nuevo establecimiento
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Establecimientos"
        subtitle="Todos los establecimientos de la plataforma."
        icon={Building2}
        actions={createButton}
      />

      <GlassCard>
        <CardContent className="p-6">
          {isError ? (
            <ErrorState message="No se pudieron cargar los establecimientos." onRetry={fetchEstablishments} />
          ) : (
            <DataTable
              data={establishments}
              columns={columns}
              rowKey={(establishment) => establishment.id}
              isLoading={isLoading && establishments.length === 0}
              emptyState={
                <EmptyState
                  icon={Building2}
                  title="Sin establecimientos"
                  message="Todavía no hay establecimientos creados."
                  action={createButton}
                />
              }
              actions={(establishment) => (
                <>
                  <RowActionButton
                    label={`Editar ${establishment.name}`}
                    icon={Pencil}
                    tone="edit"
                    onClick={() => handleEdit(establishment)}
                  />
                  <RowActionButton
                    label={`Eliminar ${establishment.name}`}
                    icon={Trash2}
                    tone="danger"
                    onClick={() => {
                      setToDelete(establishment);
                      setDeleteOpen(true);
                    }}
                  />
                </>
              )}
            />
          )}
        </CardContent>
      </GlassCard>

      <EstablishmentDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        onSubmit={handleSubmit}
        establishment={selectedEstablishment}
        mode={mode}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar establecimiento"
        description={`Se eliminará ${toDelete?.name ?? "el establecimiento"} con sus mesas, menús, empleados y ajustes. Si ya tiene pedidos, pagos u otro historial no se puede eliminar. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
