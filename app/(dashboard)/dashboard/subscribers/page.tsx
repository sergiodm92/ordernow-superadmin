"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Store, Wallet } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar, type FilterBarSelect } from "@/components/common/FilterBar";
import { GlassCard } from "@/components/common/GlassCard";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { StandingSummary } from "@/modules/billing/components/StandingSummary";
import { SubscribersTable } from "@/modules/billing/components/SubscribersTable";
import { useSubscribers } from "@/modules/billing/hooks/useBilling";
import { BILLING_PAGE_SIZE } from "@/modules/billing/services/billingService";
import { BILLABLE_PLAN_TYPES, planTypeLabel } from "@/modules/billing/utils/billingLabels";
import {
  countByStanding,
  EMPTY_SUBSCRIBERS_FILTERS,
  filterSubscribers,
  hasActiveSubscribersFilters,
  sortSubscribers,
  standingLabel,
  SUBSCRIBER_STANDINGS,
  type SubscribersFilters,
} from "@/modules/billing/utils/subscribers";
import { establishmentDetailPath } from "@/modules/admin/utils/establishmentDetail";

/** The tab of the establishment page that has its subscription: payments, bonifications and what it owes. */
const SUBSCRIPTION_TAB = "suscripcion";

export default function SubscribersPage() {
  const router = useRouter();
  const { data, isPending, isError, isFetching, refetch } = useSubscribers();
  const [filters, setFilters] = useState<SubscribersFilters>(EMPTY_SUBSCRIBERS_FILTERS);
  const [page, setPage] = useState(0);

  const subscribers = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => countByStanding(subscribers), [subscribers]);
  const rows = useMemo(() => sortSubscribers(filterSubscribers(subscribers, filters)), [subscribers, filters]);

  // A filter changes what the pages hold: back to the first one
  const updateFilters = (patch: Partial<SubscribersFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(0);
  };

  // The list can shrink under the pager (a refresh, another admin's payment): never a page past the last one
  const totalPages = Math.ceil(rows.length / BILLING_PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(totalPages - 1, 0));
  const visible = rows.slice(currentPage * BILLING_PAGE_SIZE, (currentPage + 1) * BILLING_PAGE_SIZE);
  const filtered = hasActiveSubscribersFilters(filters);

  const selects: FilterBarSelect[] = [
    {
      key: "standing",
      label: "Estado del pago",
      value: filters.standing,
      onChange: (value) => updateFilters({ standing: value as SubscribersFilters["standing"] }),
      options: SUBSCRIBER_STANDINGS.map((value) => ({ value, label: standingLabel(value) })),
      allLabel: "Todos los estados",
    },
    {
      key: "plan",
      label: "Plan",
      value: filters.plan,
      onChange: (value) => updateFilters({ plan: value }),
      // FREE too: it is not sold, but where the Free plan is on, restaurants that nothing covers sit on it.
      options: ["FREE", ...BILLABLE_PLAN_TYPES].map((value) => ({ value, label: planTypeLabel(value) })),
      allLabel: "Todos los planes",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suscripciones"
        subtitle="Quién pagó, quién falta pagar y quién se dio de baja. Tocá un restaurante para ver su detalle."
        icon={Wallet}
        actions={
          <Button type="button" variant="outline" className="rounded-xl" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={isFetching ? "mr-2 h-4 w-4 animate-spin" : "mr-2 h-4 w-4"} aria-hidden="true" />
            Actualizar
          </Button>
        }
      />

      <GlassCard>
        <CardContent className="space-y-4 p-6">
          {isError && !data ? (
            <ErrorState message="No se pudo cargar el estado de las suscripciones." onRetry={() => refetch()} />
          ) : (
            <>
              <StandingSummary
                counts={counts}
                selected={filters.standing}
                onSelect={(standing) => updateFilters({ standing })}
                disabled={isPending}
              />

              <FilterBar
                searchValue={filters.q}
                onSearchChange={(q) => updateFilters({ q })}
                searchPlaceholder="Buscar por restaurante, dueño o email"
                searchMaxLength={100}
                filters={selects}
                childrenActive={filters.pendingClaim}
                onClear={() => {
                  setFilters(EMPTY_SUBSCRIBERS_FILTERS);
                  setPage(0);
                }}
              >
                <Button
                  type="button"
                  variant={filters.pendingClaim ? "brand" : "outline"}
                  aria-pressed={filters.pendingClaim}
                  className="rounded-xl"
                  onClick={() => updateFilters({ pendingClaim: !filters.pendingClaim })}
                >
                  Con comprobante por revisar
                </Button>
              </FilterBar>

              <SubscribersTable
                subscribers={visible}
                isLoading={isPending}
                onOpen={(subscriber) => router.push(`${establishmentDetailPath(subscriber.establishmentId)}?tab=${SUBSCRIPTION_TAB}`)}
                emptyState={
                  <EmptyState
                    icon={Store}
                    title={filtered ? "Sin coincidencias" : "Sin restaurantes"}
                    message={filtered ? "Ningún restaurante coincide con los filtros." : "Todavía no hay restaurantes en la plataforma."}
                  />
                }
              />

              {!isPending && subscribers.length > 0 && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {filtered ? `${rows.length} de ${subscribers.length} restaurantes` : `${subscribers.length} restaurantes en total`}
                </p>
              )}
              <Pager page={currentPage} totalPages={totalPages} onPageChange={setPage} className="mt-0" />
            </>
          )}
        </CardContent>
      </GlassCard>
    </div>
  );
}
