"use client";

import { useEffect, useMemo, useState } from "react";
import { Ban, Gift, Plus } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RowActionButton } from "@/components/common/DataTable";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar, type FilterBarSelect } from "@/components/common/FilterBar";
import { GlassCard } from "@/components/common/GlassCard";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { OwnerFilter } from "@/modules/billing/components/BillingFilters";
import { CreateGrantDialog } from "@/modules/billing/components/CreateGrantDialog";
import { EstablishmentPicker } from "@/modules/billing/components/EstablishmentPicker";
import { GrantsTable, canRevokeGrant } from "@/modules/billing/components/GrantsTable";
import { RevokeGrantDialog } from "@/modules/billing/components/RevokeGrantDialog";
import { useGrantsPage } from "@/modules/billing/hooks/useBilling";
import { BILLING_PAGE_SIZE } from "@/modules/billing/services/billingService";
import type { SubscriptionGrant } from "@/modules/billing/types/billing";
import { EMPTY_GRANTS_FILTERS, hasActiveGrantsFilters, toGrantsQuery, type GrantsFilters } from "@/modules/billing/utils/billingFilters";
import { GRANT_STATES, GRANT_TYPES, grantStateLabel, grantTypeLabel } from "@/modules/billing/utils/billingLabels";

export default function GrantsPage() {
  const [filters, setFilters] = useState<GrantsFilters>(EMPTY_GRANTS_FILTERS);
  const [page, setPage] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  // The grant picked is kept while the dialog fades out, so its text does not blank mid-animation.
  const [revokeTarget, setRevokeTarget] = useState<SubscriptionGrant | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);

  const updateFilters = (patch: Partial<GrantsFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(0);
  };

  const query = useMemo(() => toGrantsQuery(filters, page, BILLING_PAGE_SIZE), [filters, page]);
  const { data, isPending, isError, isPlaceholderData, refetch } = useGrantsPage(query);
  const grants = useMemo(() => data?.content ?? [], [data]);
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;

  useEffect(() => {
    if (!isPlaceholderData && data && page > 0 && page >= totalPages) setPage(Math.max(totalPages - 1, 0));
  }, [data, isPlaceholderData, page, totalPages]);

  const filtered = hasActiveGrantsFilters(filters);

  const selects: FilterBarSelect[] = [
    {
      key: "type",
      label: "Tipo",
      value: filters.type,
      onChange: (value) => updateFilters({ type: value as GrantsFilters["type"] }),
      options: GRANT_TYPES.map((value) => ({ value, label: grantTypeLabel(value) })),
      allLabel: "Todos los tipos",
    },
    {
      key: "state",
      label: "Estado",
      value: filters.state,
      onChange: (value) => updateFilters({ state: value as GrantsFilters["state"] }),
      options: GRANT_STATES.map((value) => ({ value, label: grantStateLabel(value) })),
      allLabel: "Todos los estados",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bonificaciones"
        subtitle="Meses gratis y descuentos que se dan a un restaurante. Su administrador los ve en su sección de facturación."
        icon={Gift}
        actions={
          <Button type="button" variant="brand" className="rounded-xl" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Nueva bonificación
          </Button>
        }
      />

      <GlassCard>
        <CardContent className="space-y-4 p-6">
          <FilterBar
            filters={selects}
            childrenActive={filters.establishmentId !== null || filters.ownerId !== ""}
            onClear={() => {
              setFilters(EMPTY_GRANTS_FILTERS);
              setPage(0);
            }}
          >
            <div className="w-full sm:w-[260px]">
              <EstablishmentPicker
                value={filters.establishmentId}
                placeholder="Todos los restaurantes"
                clearLabel="Todos los restaurantes"
                aria-label="Filtrar por restaurante"
                onChange={(id) => updateFilters({ establishmentId: id })}
              />
            </div>
            <OwnerFilter value={filters.ownerId} onChange={(ownerId) => updateFilters({ ownerId })} />
          </FilterBar>

          {isError ? (
            <ErrorState message="No se pudieron cargar las bonificaciones." onRetry={() => refetch()} />
          ) : (
            <>
              <GrantsTable
                grants={grants}
                isLoading={isPending}
                actions={(grant) =>
                  canRevokeGrant(grant) ? (
                    <RowActionButton
                      label={`Revocar la bonificación de ${grant.establishmentName}`}
                      icon={Ban}
                      tone="danger"
                      onClick={() => {
                        setRevokeTarget(grant);
                        setRevokeOpen(true);
                      }}
                    />
                  ) : null
                }
                emptyState={
                  <EmptyState
                    icon={Gift}
                    title={filtered ? "Sin coincidencias" : "Sin bonificaciones"}
                    message={filtered ? "Ninguna bonificación coincide con los filtros." : "Todavía no se dio ninguna bonificación."}
                    action={
                      filtered ? undefined : (
                        <Button type="button" variant="outline" onClick={() => setCreateOpen(true)}>
                          Crear la primera
                        </Button>
                      )
                    }
                  />
                }
              />
              {totalElements > 0 && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {totalElements} {totalElements === 1 ? "bonificación" : "bonificaciones"} en total
                </p>
              )}
              <Pager page={page} totalPages={totalPages} onPageChange={setPage} disabled={isPlaceholderData} className="mt-0" />
            </>
          )}
        </CardContent>
      </GlassCard>

      <CreateGrantDialog open={createOpen} onOpenChange={setCreateOpen} initialEstablishmentIds={filters.establishmentId !== null ? [filters.establishmentId] : undefined} />
      <RevokeGrantDialog grant={revokeTarget} open={revokeOpen} onOpenChange={setRevokeOpen} />
    </div>
  );
}
