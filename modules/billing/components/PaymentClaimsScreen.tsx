"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileCheck2, Hourglass } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar } from "@/components/common/FilterBar";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { parseEstablishmentId } from "@/modules/admin/utils/establishmentDetail";
import { usePaymentClaimsPage, usePendingPaymentClaimsCount } from "../hooks/useBilling";
import { BILLING_PAGE_SIZE } from "../services/billingService";
import {
  DEFAULT_PAYMENT_CLAIMS_FILTERS,
  PAYMENT_CLAIMS_RESTAURANT_PARAM,
  hasActivePaymentClaimsFilters,
  toPaymentClaimsQuery,
  type PaymentClaimsFilters,
} from "../utils/billingFilters";
import { EstablishmentPicker } from "./EstablishmentPicker";
import { PaymentClaimStatusFilter } from "./PaymentClaimStatusFilter";
import { PaymentClaimsTable } from "./PaymentClaimsTable";
import { usePaymentClaimActions } from "./usePaymentClaimActions";

/** What the list says when it is empty, for the filters it has. */
const emptyCopy = (filters: PaymentClaimsFilters): { title: string; message: string } => {
  if (filters.status === "PENDING") {
    return filters.establishmentId === null
      ? { title: "Nada por revisar", message: "No hay comprobantes pendientes. Cuando un restaurante avise una transferencia, aparece aquí." }
      : { title: "Nada por revisar", message: "Este restaurante no tiene comprobantes pendientes." };
  }
  return { title: "Sin coincidencias", message: "Ningún comprobante coincide con los filtros." };
};

/**
 * "Comprobantes": the receipts of transfers the restaurants send. The queue to review (PENDING) by default, oldest
 * first as the server sends it; each one is confirmed (its payment is registered) or rejected with a reason the
 * restaurant reads. `?restaurante=<id>` opens it filtered by one restaurant (the link of its subscription tab and of
 * "Registrar pago").
 */
export function PaymentClaimsScreen() {
  const searchParams = useSearchParams();
  const restaurantParam = searchParams?.get(PAYMENT_CLAIMS_RESTAURANT_PARAM) ?? null;

  const [filters, setFilters] = useState<PaymentClaimsFilters>(() => ({
    ...DEFAULT_PAYMENT_CLAIMS_FILTERS,
    establishmentId: parseEstablishmentId(restaurantParam),
  }));
  const [page, setPage] = useState(0);

  // A link to another restaurant while the page is open (the URL changes, the page stays mounted): follow it.
  useEffect(() => {
    const establishmentId = parseEstablishmentId(restaurantParam);
    setFilters((current) => (current.establishmentId === establishmentId ? current : { ...current, establishmentId }));
    setPage(0);
  }, [restaurantParam]);

  // A filter changes what the pages hold: back to the first one.
  const updateFilters = (patch: Partial<PaymentClaimsFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(0);
  };

  const query = useMemo(() => toPaymentClaimsQuery(filters, page, BILLING_PAGE_SIZE), [filters, page]);
  const { data, isPending, isError, isPlaceholderData, refetch } = usePaymentClaimsPage(query);
  const claims = useMemo(() => data?.content ?? [], [data]);
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const { data: pendingCount } = usePendingPaymentClaimsCount();

  const claimActions = usePaymentClaimActions();

  // The list shrank under the pager (a review, another admin's change): step back to the last page.
  useEffect(() => {
    if (!isPlaceholderData && data && page > 0 && page >= totalPages) setPage(Math.max(totalPages - 1, 0));
  }, [data, isPlaceholderData, page, totalPages]);

  const empty = emptyCopy(filters);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Comprobantes"
        subtitle="Las transferencias que avisan los restaurantes con su comprobante. Confirma el pago para registrarlo, o rechaza el comprobante con un motivo que el restaurante verá."
        icon={FileCheck2}
      />

      <InlineNotice tone="info" role="note" icon={Hourglass}>
        Un comprobante pendiente no estira la gracia: confírmalo antes de que pasen 5 días del fin del ciclo. Después el local se bloquea y, al
        confirmarlo, el período nuevo arranca ese día. Los pendientes se listan del más antiguo al más nuevo.
      </InlineNotice>

      <GlassCard>
        <CardContent className="space-y-4 p-6">
          <FilterBar childrenActive={hasActivePaymentClaimsFilters(filters)} onClear={() => updateFilters(DEFAULT_PAYMENT_CLAIMS_FILTERS)}>
            <PaymentClaimStatusFilter value={filters.status} onChange={(status) => updateFilters({ status })} pendingCount={pendingCount} />
            <div className="w-full sm:w-[260px]">
              <EstablishmentPicker
                value={filters.establishmentId}
                placeholder="Todos los restaurantes"
                clearLabel="Todos los restaurantes"
                aria-label="Filtrar por restaurante"
                onChange={(id) => updateFilters({ establishmentId: id })}
              />
            </div>
          </FilterBar>

          {isError ? (
            <ErrorState message="No se pudieron cargar los comprobantes." onRetry={() => refetch()} />
          ) : (
            <>
              <PaymentClaimsTable
                claims={claims}
                isLoading={isPending}
                actions={claimActions.renderActions}
                emptyState={
                  <EmptyState
                    icon={FileCheck2}
                    title={empty.title}
                    message={empty.message}
                    action={
                      filters.status === "ALL" ? undefined : (
                        <Button type="button" variant="outline" onClick={() => updateFilters({ status: "ALL" })}>
                          Ver todos los estados
                        </Button>
                      )
                    }
                  />
                }
              />
              {totalElements > 0 && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {totalElements} {totalElements === 1 ? "comprobante" : "comprobantes"} en total
                </p>
              )}
              <Pager page={page} totalPages={totalPages} onPageChange={setPage} disabled={isPlaceholderData} className="mt-0" />
            </>
          )}
        </CardContent>
      </GlassCard>

      {claimActions.dialogs}
    </div>
  );
}
