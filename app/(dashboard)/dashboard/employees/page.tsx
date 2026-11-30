"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2, UserRound } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable, RowActionButton, type DataTableColumn } from "@/components/common/DataTable";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar } from "@/components/common/FilterBar";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { StatusPill } from "@/components/common/StatusPill";
import { EMPLOYEES_QUERY_KEY, useEmployeesPage } from "@/modules/admin/hooks/useEmployees";
import { useEstablishments } from "@/modules/admin/hooks/useEstablishments";
import { deleteEmployeeService } from "@/modules/admin/services/employeeService";
import type { IEmployee } from "@/modules/admin/types/employee";

const PAGE_SIZE = 20;

export default function EmployeesPage() {
  const [page, setPage] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  // The last row picked is kept while the confirmation fades out, so its text does not blank mid-animation.
  const [toDelete, setToDelete] = useState<IEmployee | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const queryClient = useQueryClient();
  const { data, isPending, isError, isPlaceholderData, refetch } = useEmployeesPage({ page, size: PAGE_SIZE });
  const employees = useMemo(() => data?.content ?? [], [data]);
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;

  // The employee payload only carries `establishmentId`: the names come from the establishments list.
  const { establishments, isLoading: loadingEstablishments, fetchEstablishments } = useEstablishments();
  useEffect(() => {
    fetchEstablishments();
  }, [fetchEstablishments]);
  const establishmentNames = useMemo(
    () => new Map(establishments.map((establishment) => [establishment.id, establishment.name])),
    [establishments],
  );

  // Deleting the last employee of the last page leaves the pager past the end: step back to the last page.
  useEffect(() => {
    if (!isPlaceholderData && data && page > 0 && page >= totalPages) setPage(Math.max(totalPages - 1, 0));
  }, [data, isPlaceholderData, page, totalPages]);

  // GET /employees has no text search: this only narrows the page that is loaded.
  const term = searchTerm.trim().toLowerCase();
  const visibleEmployees = useMemo(
    () =>
      term === ""
        ? employees
        : employees.filter(
            (employee) =>
              employee.firstName.toLowerCase().includes(term) ||
              employee.lastName.toLowerCase().includes(term) ||
              employee.email.toLowerCase().includes(term),
          ),
    [employees, term],
  );

  // The backend answers a failure with its own message (a ticket or delivery still references the
  // employee...) and the axios interceptor toasts it: the dialog just stays open.
  const deleteEmployee = useMutation({ mutationFn: deleteEmployeeService });

  const handleConfirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteEmployee.mutateAsync(toDelete.id);
    } catch {
      return;
    }
    toast.success(`Empleado ${toDelete.firstName} ${toDelete.lastName} eliminado`);
    setDeleteOpen(false);
    queryClient.invalidateQueries({ queryKey: [EMPLOYEES_QUERY_KEY] });
  };

  const renderEstablishment = (employee: IEmployee) => {
    const name = establishmentNames.get(employee.establishmentId);
    if (name) return name;
    // Not resolved (still loading, or the establishment is not in the list): show the id, muted.
    return (
      <span className="text-zinc-500 dark:text-zinc-400">
        {loadingEstablishments ? "…" : `Establecimiento #${employee.establishmentId}`}
      </span>
    );
  };

  const columns: DataTableColumn<IEmployee>[] = [
    {
      key: "employee",
      label: "Empleado",
      render: (employee) => (
        <div>
          <p className="font-medium text-zinc-900 dark:text-white">
            {employee.firstName} {employee.lastName}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            <BreakableEmail email={employee.email} />
          </p>
        </div>
      ),
    },
    { key: "establishment", label: "Establecimiento", render: renderEstablishment },
    { key: "position", label: "Posición" },
    { key: "department", label: "Departamento" },
    {
      key: "status",
      label: "Estado",
      render: (employee) =>
        employee.isActive ? (
          <StatusPill tone="success">Activo</StatusPill>
        ) : (
          <StatusPill tone="neutral">Inactivo</StatusPill>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Empleados"
        subtitle="El personal de todos los establecimientos."
        icon={UserRound}
      />

      <GlassCard>
        <CardContent className="space-y-4 p-6">
          <FilterBar
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Buscar por nombre o email"
            onClear={() => setSearchTerm("")}
          />

          {term !== "" && (
            <InlineNotice tone="info">
              La búsqueda filtra solo los empleados de esta página: el backend no permite buscar entre todos.
            </InlineNotice>
          )}

          {isError ? (
            <ErrorState message="No se pudieron cargar los empleados." onRetry={() => refetch()} />
          ) : (
            <>
              <DataTable
                data={visibleEmployees}
                columns={columns}
                rowKey={(employee) => employee.id}
                isLoading={isPending}
                emptyState={
                  <EmptyState
                    icon={UserRound}
                    title={term !== "" ? "Sin coincidencias en esta página" : "Sin empleados"}
                    message={
                      term !== ""
                        ? "Ningún empleado de esta página coincide con la búsqueda."
                        : "Todavía no hay empleados registrados."
                    }
                  />
                }
                actions={(employee) => (
                  <RowActionButton
                    label={`Eliminar a ${employee.firstName} ${employee.lastName}`}
                    icon={Trash2}
                    tone="danger"
                    onClick={() => {
                      setToDelete(employee);
                      setDeleteOpen(true);
                    }}
                  />
                )}
              />
              {totalElements > 0 && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {totalElements} {totalElements === 1 ? "empleado" : "empleados"} en total
                </p>
              )}
              <Pager page={page} totalPages={totalPages} onPageChange={setPage} disabled={isPlaceholderData} className="mt-0" />
            </>
          )}
        </CardContent>
      </GlassCard>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar empleado"
        description={`Se eliminará el registro de ${toDelete ? `${toDelete.firstName} ${toDelete.lastName}` : "el empleado"}. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        isLoading={deleteEmployee.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
