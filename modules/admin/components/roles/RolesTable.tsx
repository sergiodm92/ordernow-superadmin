"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Eye, Pencil, SearchX, Shield, Star, Trash2, UserCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BrandChip } from "@/components/common/BrandChip";
import { DataTable, RowActionButton, type DataTableColumn } from "@/components/common/DataTable";
import { EmptyState } from "@/components/common/EmptyState";
import { FilterBar } from "@/components/common/FilterBar";
import { StatusPill } from "@/components/common/StatusPill";
import type { Role } from "../../types/role";

interface RolesTableProps {
  roles: Role[];
  isLoading?: boolean;
  onEdit: (role: Role) => void;
  /** The user asked to delete the role: the page confirms it. */
  onDelete: (role: Role) => void;
  /** Shown in the empty state when there are no roles at all (a "Nuevo rol" button). */
  emptyAction?: ReactNode;
}

const permissionsLabel = (count: number) => `${count} ${count === 1 ? "permiso" : "permisos"}`;

const RoleDefaultPill = ({ isDefault }: { isDefault: boolean | null }) =>
  isDefault ? (
    <StatusPill tone="info" icon={Star}>
      Por defecto
    </StatusPill>
  ) : (
    <span className="text-zinc-500 dark:text-zinc-400">—</span>
  );

export function RolesTable({ roles, isLoading = false, onEdit, onDelete, emptyAction }: RolesTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  // The role being shown is kept while its dialog fades out, so the dialog does not blank mid-animation.
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // The backend sends roles in no particular order: the most privileged (level 1) first.
  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return roles
      .filter(
        (role) => term === "" || role.name.toLowerCase().includes(term) || role.description.toLowerCase().includes(term)
      )
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  }, [roles, searchTerm]);

  const columns: DataTableColumn<Role>[] = [
    {
      key: "name",
      label: "Nombre",
      render: (role) => <span className="font-medium text-zinc-900 dark:text-white">{role.name}</span>,
    },
    { key: "description", label: "Descripción" },
    {
      key: "level",
      label: "Nivel",
      render: (role) => (
        <StatusPill tone="neutral" icon={Shield}>
          Nivel {role.level}
        </StatusPill>
      ),
    },
    { key: "isDefault", label: "Estado", render: (role) => <RoleDefaultPill isDefault={role.isDefault} /> },
    {
      key: "permissions",
      label: "Permisos",
      render: (role) => <BrandChip>{permissionsLabel(role.permissions.length)}</BrandChip>,
    },
  ];

  const emptyState =
    roles.length === 0 ? (
      <EmptyState icon={UserCircle} title="Sin roles" message="Todavía no hay roles creados." action={emptyAction} />
    ) : (
      <EmptyState icon={SearchX} title="Sin resultados" message="Ningún rol coincide con la búsqueda." />
    );

  return (
    <div className="space-y-4">
      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Buscar roles..."
        onClear={() => setSearchTerm("")}
      />

      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(role) => role.id}
        isLoading={isLoading}
        emptyState={emptyState}
        actions={(role) => (
          <>
            <RowActionButton
              label={`Ver el detalle de ${role.name}`}
              icon={Eye}
              onClick={() => {
                setSelectedRole(role);
                setDetailOpen(true);
              }}
            />
            <RowActionButton label={`Editar ${role.name}`} icon={Pencil} tone="edit" onClick={() => onEdit(role)} />
            <RowActionButton label={`Eliminar ${role.name}`} icon={Trash2} tone="danger" onClick={() => onDelete(role)} />
          </>
        )}
      />

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detalles del rol</DialogTitle>
            <DialogDescription>{selectedRole?.name}</DialogDescription>
          </DialogHeader>
          {selectedRole && (
            <div className="space-y-5">
              <div>
                <h4 className="mb-1 text-sm font-medium text-zinc-900 dark:text-white">Descripción</h4>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{selectedRole.description}</p>
              </div>
              <div className="flex flex-wrap gap-6">
                <div>
                  <h4 className="mb-1 text-sm font-medium text-zinc-900 dark:text-white">Nivel</h4>
                  <StatusPill tone="neutral" icon={Shield}>
                    Nivel {selectedRole.level}
                  </StatusPill>
                </div>
                <div>
                  <h4 className="mb-1 text-sm font-medium text-zinc-900 dark:text-white">Estado</h4>
                  {selectedRole.isDefault ? (
                    <StatusPill tone="info" icon={Star}>
                      Por defecto
                    </StatusPill>
                  ) : (
                    <StatusPill tone="neutral">No es el rol por defecto</StatusPill>
                  )}
                </div>
              </div>
              <div>
                <h4 className="mb-2 text-sm font-medium text-zinc-900 dark:text-white">
                  Permisos ({selectedRole.permissions.length})
                </h4>
                {selectedRole.permissions.length === 0 ? (
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">Este rol no otorga ningún permiso.</p>
                ) : (
                  <div className="flex max-h-[220px] flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-zinc-200/60 p-3 dark:border-white/10">
                    {[...selectedRole.permissions]
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((permission) => (
                        <BrandChip key={permission.id} title={permission.description} className="font-mono">
                          {permission.name}
                        </BrandChip>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
