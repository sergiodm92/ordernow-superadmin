"use client";

import { useCallback, useMemo, useState } from "react";
import { Building2, ChevronsDownUp, ChevronsUpDown, Plus, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar } from "@/components/common/FilterBar";
import { GlassCard } from "@/components/common/GlassCard";
import { PageHeader } from "@/components/common/PageHeader";
import { EstablishmentDialog } from "@/modules/admin/components/establishments/EstablishmentDialog";
import { FiscalModuleDialog } from "@/modules/admin/components/establishments/FiscalModuleDialog";
import { GroupedEstablishmentsTable } from "@/modules/admin/components/establishments/GroupedEstablishmentsTable";
import { useEstablishments } from "@/modules/admin/hooks/useEstablishments";
import { useEstablishmentsOverview } from "@/modules/admin/hooks/useEstablishmentsOverview";
import type { EstablishmentOverview, IEstablishment } from "@/modules/admin/types/establishment";
import { filterEstablishmentsOverview, groupEstablishmentsByOwner } from "@/modules/admin/utils/establishmentGroups";

export default function EstablishmentsPage() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedEstablishment, setSelectedEstablishment] = useState<IEstablishment | undefined>();
  const [mode, setMode] = useState<"create" | "edit">("create");
  // The establishment whose full record is being fetched for the edit form (its edit button waits).
  const [editingId, setEditingId] = useState<number | null>(null);

  // The last row picked is kept while the confirmation fades out, so its text does not blank mid-animation.
  const [toDelete, setToDelete] = useState<EstablishmentOverview | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Same as the delete target: the last row picked is kept while the dialog fades out.
  const [fiscalTarget, setFiscalTarget] = useState<EstablishmentOverview | null>(null);
  const [fiscalOpen, setFiscalOpen] = useState(false);

  const [search, setSearch] = useState("");
  // Keys of the owners whose establishments are shown. Everything starts collapsed.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const overview = useEstablishmentsOverview();
  const { loadEstablishment, createEstablishment, updateEstablishment, deleteEstablishment } = useEstablishments();

  const total = overview.data?.length ?? 0;
  const groups = useMemo(
    () => groupEstablishmentsByOwner(filterEstablishmentsOverview(overview.data ?? [], search)),
    [overview.data, search]
  );
  const expandableKeys = useMemo(() => groups.filter((group) => group.expandable).map((group) => group.key), [groups]);
  const allExpanded = expandableKeys.every((key) => expanded.has(key));
  const noneExpanded = expandableKeys.every((key) => !expanded.has(key));

  const toggleGroup = useCallback((key: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }, []);
  const expandAll = () => setExpanded(new Set(expandableKeys));
  const collapseAll = () => setExpanded(new Set());

  const handleCreate = () => {
    setMode("create");
    setSelectedEstablishment(undefined);
    setIsOpen(true);
  };

  // The overview rows lack country, state and the owner id, so the form is opened with the full record.
  const handleEdit = async (row: EstablishmentOverview) => {
    setEditingId(row.id);
    try {
      const establishment = await loadEstablishment(row.id);
      setMode("edit");
      setSelectedEstablishment(establishment);
      setIsOpen(true);
    } catch {
      // The axios interceptor already toasted the backend's reason; the table stays as it is.
    } finally {
      setEditingId(null);
    }
  };

  // A failure rejects: the dialog stays open for a retry. The axios interceptor already toasted the
  // backend's reason, except for the owner-limit 409, which the dialog explains inline under the owner.
  const handleSubmit = async (data: Parameters<typeof createEstablishment>[0]) => {
    if (mode === "create") {
      await createEstablishment(data);
    } else if (selectedEstablishment) {
      // UpdateEstablishmentDto doesn't accept userOwnerId — the backend's
      // whitelist validation 400s if it's present, so strip it here.
      const { userOwnerId: _userOwnerId, ...updateData } = data;
      await updateEstablishment(selectedEstablishment.id, updateData);
    }
    setIsOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!toDelete) return;
    setIsDeleting(true);
    const deleted = await deleteEstablishment(toDelete.id);
    setIsDeleting(false);
    if (deleted) setDeleteOpen(false);
  };

  const createButton = (
    <Button variant="brand" onClick={handleCreate}>
      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
      Nuevo establecimiento
    </Button>
  );

  const emptyState =
    total === 0 ? (
      <EmptyState
        icon={Building2}
        title="Sin establecimientos"
        message="Todavía no hay establecimientos creados."
        action={createButton}
      />
    ) : (
      <EmptyState
        icon={SearchX}
        title="Sin resultados"
        message="Ningún propietario ni establecimiento coincide con la búsqueda."
      />
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Establecimientos"
        subtitle="Todos los establecimientos de la plataforma, agrupados por propietario."
        icon={Building2}
        actions={createButton}
      />

      <GlassCard>
        <CardContent className="space-y-4 p-6">
          {overview.isError ? (
            <ErrorState message="No se pudieron cargar los establecimientos." onRetry={() => overview.refetch()} />
          ) : (
            <>
              {(overview.isPending || total > 0) && (
                <FilterBar
                  searchValue={search}
                  onSearchChange={setSearch}
                  searchPlaceholder="Buscar por propietario o establecimiento..."
                  onClear={() => setSearch("")}
                >
                  {expandableKeys.length > 0 && (
                    <>
                      <Button type="button" variant="outline" size="sm" disabled={allExpanded} onClick={expandAll}>
                        <ChevronsUpDown className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        Expandir todo
                      </Button>
                      <Button type="button" variant="outline" size="sm" disabled={noneExpanded} onClick={collapseAll}>
                        <ChevronsDownUp className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        Contraer todo
                      </Button>
                    </>
                  )}
                </FilterBar>
              )}

              <GroupedEstablishmentsTable
                groups={groups}
                expanded={expanded}
                onToggleGroup={toggleGroup}
                onEdit={handleEdit}
                onDelete={(establishment) => {
                  setToDelete(establishment);
                  setDeleteOpen(true);
                }}
                onFiscalModule={(establishment) => {
                  setFiscalTarget(establishment);
                  setFiscalOpen(true);
                }}
                editingId={editingId}
                isLoading={overview.isPending}
                emptyState={emptyState}
              />
            </>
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

      {fiscalTarget && (
        <FiscalModuleDialog
          // A new establishment starts with a clean dialog (no confirmation step or error of the previous one).
          key={fiscalTarget.id}
          establishment={fiscalTarget}
          open={fiscalOpen}
          onOpenChange={setFiscalOpen}
        />
      )}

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
