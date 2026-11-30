"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Lock, Pencil, SearchX, Trash2 } from "lucide-react";
import { BrandChip } from "@/components/common/BrandChip";
import { DataTable, RowActionButton, type DataTableColumn } from "@/components/common/DataTable";
import { EmptyState } from "@/components/common/EmptyState";
import { FilterBar } from "@/components/common/FilterBar";
import { Pager } from "@/components/common/Pager";
import type { PermissionDTO } from "../../types/permission";

const PAGE_SIZE = 20;

/** The part of `resource:action` before the first colon: what the permission is about. */
export const permissionFeature = (permission: PermissionDTO): string => permission.name.split(":")[0] || permission.name;

interface PermissionsTableProps {
  permissions: PermissionDTO[];
  isLoading?: boolean;
  onEdit: (permission: PermissionDTO) => void;
  /** The user asked to delete the permission: the page confirms it. */
  onDelete: (permission: PermissionDTO) => void;
  /** Shown in the empty state when there are no permissions at all (a "Nuevo permiso" button). */
  emptyAction?: ReactNode;
}

/** Permissions grouped by feature (the filter), searchable, and paged on the client (the backend sends them all). */
export function PermissionsTable({ permissions, isLoading = false, onEdit, onDelete, emptyAction }: PermissionsTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [featureFilter, setFeatureFilter] = useState("");
  const [page, setPage] = useState(0);

  const features = useMemo(
    () => Array.from(new Set(permissions.map(permissionFeature))).sort((a, b) => a.localeCompare(b)),
    [permissions]
  );

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return permissions
      .filter(
        (permission) =>
          (featureFilter === "" || permissionFeature(permission) === featureFilter) &&
          (term === "" ||
            permission.name.toLowerCase().includes(term) ||
            permission.description.toLowerCase().includes(term))
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [permissions, searchTerm, featureFilter]);

  // Deleting the last row of the last page leaves `page` past the end: show the last page instead.
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(totalPages - 1, 0));
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  const columns: DataTableColumn<PermissionDTO>[] = [
    {
      key: "feature",
      label: "Característica",
      render: (permission) => <BrandChip>{permissionFeature(permission)}</BrandChip>,
    },
    {
      key: "name",
      label: "Permiso",
      render: (permission) => (
        <span className="font-mono text-xs font-medium text-zinc-900 dark:text-white">{permission.name}</span>
      ),
    },
    { key: "description", label: "Descripción" },
  ];

  const filtersActive = searchTerm.trim() !== "" || featureFilter !== "";

  const emptyState =
    permissions.length === 0 ? (
      <EmptyState icon={Lock} title="Sin permisos" message="Todavía no hay permisos creados." action={emptyAction} />
    ) : (
      <EmptyState icon={SearchX} title="Sin resultados" message="Ningún permiso coincide con la búsqueda o el filtro." />
    );

  return (
    <div className="space-y-4">
      <FilterBar
        searchValue={searchTerm}
        onSearchChange={(value) => {
          setSearchTerm(value);
          setPage(0);
        }}
        searchPlaceholder="Buscar permisos..."
        filters={[
          {
            key: "feature",
            label: "Filtrar por característica",
            value: featureFilter,
            onChange: (value) => {
              setFeatureFilter(value);
              setPage(0);
            },
            allLabel: "Todas las características",
            options: features.map((feature) => ({ value: feature, label: feature })),
          },
        ]}
        onClear={() => {
          setSearchTerm("");
          setFeatureFilter("");
          setPage(0);
        }}
      />

      <DataTable
        data={visible}
        columns={columns}
        rowKey={(permission) => permission.id}
        isLoading={isLoading}
        emptyState={emptyState}
        actions={(permission) => (
          <>
            <RowActionButton
              label={`Editar ${permission.name}`}
              icon={Pencil}
              tone="edit"
              onClick={() => onEdit(permission)}
            />
            <RowActionButton
              label={`Eliminar ${permission.name}`}
              icon={Trash2}
              tone="danger"
              onClick={() => onDelete(permission)}
            />
          </>
        )}
      />

      {!isLoading && filtered.length > 0 && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {filtered.length} {filtered.length === 1 ? "permiso" : "permisos"}
          {filtersActive ? " con este filtro" : " en total"}
        </p>
      )}
      <Pager page={currentPage} totalPages={totalPages} onPageChange={setPage} className="mt-0" />
    </div>
  );
}
