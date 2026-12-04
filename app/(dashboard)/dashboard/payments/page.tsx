"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Receipt } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar, type FilterBarSelect } from "@/components/common/FilterBar";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { DateFilter, OwnerFilter } from "@/modules/billing/components/BillingFilters";
import { EstablishmentPicker } from "@/modules/billing/components/EstablishmentPicker";
import { PaymentsTable } from "@/modules/billing/components/PaymentsTable";
import { RegisterPaymentDialog } from "@/modules/billing/components/RegisterPaymentDialog";
import { usePaymentActions } from "@/modules/billing/components/usePaymentActions";
import { usePaymentsPage } from "@/modules/billing/hooks/useBilling";
import { BILLING_PAGE_SIZE } from "@/modules/billing/services/billingService";
import {
  EMPTY_PAYMENTS_FILTERS,
  hasActivePaymentsFilters,
  isDateRangeInverted,
  toPaymentsQuery,
  type PaymentsFilters,
} from "@/modules/billing/utils/billingFilters";
import {
  PAYMENT_METHODS,
  PAYMENT_SOURCES,
  PAYMENT_STATUSES,
  paymentMethodLabel,
  paymentSourceLabel,
  paymentStatusLabel,
} from "@/modules/billing/utils/billingLabels";

export default function PaymentsPage() {
  const [filters, setFilters] = useState<PaymentsFilters>(EMPTY_PAYMENTS_FILTERS);
  const [page, setPage] = useState(0);
  const [registerOpen, setRegisterOpen] = useState(false);

  // A filter changes what the pages hold: back to the first one.
  const updateFilters = (patch: Partial<PaymentsFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(0);
  };

  const query = useMemo(() => toPaymentsQuery(filters, page, BILLING_PAGE_SIZE), [filters, page]);
  const { data, isPending, isError, isPlaceholderData, refetch } = usePaymentsPage(query);
  const payments = useMemo(() => data?.content ?? [], [data]);
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;

  const paymentActions = usePaymentActions();

  // The list shrank under the pager (a filter, another admin's change): step back to the last page.
  useEffect(() => {
    if (!isPlaceholderData && data && page > 0 && page >= totalPages) setPage(Math.max(totalPages - 1, 0));
  }, [data, isPlaceholderData, page, totalPages]);

  const filtered = hasActivePaymentsFilters(filters);
  const rangeInverted = isDateRangeInverted(filters.from, filters.to);

  const selects: FilterBarSelect[] = [
    {
      key: "source",
      label: "Origen",
      value: filters.source,
      onChange: (value) => updateFilters({ source: value as PaymentsFilters["source"] }),
      options: PAYMENT_SOURCES.map((value) => ({ value, label: paymentSourceLabel(value) })),
      allLabel: "Todos los orígenes",
    },
    {
      key: "status",
      label: "Estado",
      value: filters.status,
      onChange: (value) => updateFilters({ status: value as PaymentsFilters["status"] }),
      options: PAYMENT_STATUSES.map((value) => ({ value, label: paymentStatusLabel(value) })),
      allLabel: "Todos los estados",
    },
    {
      key: "method",
      label: "Método",
      value: filters.method,
      onChange: (value) => updateFilters({ method: value as PaymentsFilters["method"] }),
      options: PAYMENT_METHODS.map((value) => ({ value, label: paymentMethodLabel(value) })),
      allLabel: "Todos los métodos",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pagos"
        subtitle="Los pagos de suscripción de todos los restaurantes. Hoy se cobran en efectivo o por transferencia y se registran a mano."
        icon={Receipt}
        actions={
          <Button type="button" variant="brand" className="rounded-xl" onClick={() => setRegisterOpen(true)}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Registrar pago
          </Button>
        }
      />

      <GlassCard>
        <CardContent className="space-y-4 p-6">
          <FilterBar
            filters={selects}
            childrenActive={
              filters.establishmentId !== null || filters.ownerId !== "" || filters.from !== "" || filters.to !== ""
            }
            onClear={() => {
              setFilters(EMPTY_PAYMENTS_FILTERS);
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
            <DateFilter label="Desde" value={filters.from} onChange={(from) => updateFilters({ from })} />
            <DateFilter label="Hasta" value={filters.to} onChange={(to) => updateFilters({ to })} />
          </FilterBar>

          {rangeInverted && (
            <InlineNotice tone="warning" role="status">
              La fecha «Hasta» es anterior a «Desde»: no hay pagos en ese rango.
            </InlineNotice>
          )}

          {isError ? (
            <ErrorState message="No se pudieron cargar los pagos." onRetry={() => refetch()} />
          ) : (
            <>
              <PaymentsTable
                payments={payments}
                isLoading={isPending}
                actions={paymentActions.renderActions}
                emptyState={
                  <EmptyState
                    icon={Receipt}
                    title={filtered ? "Sin coincidencias" : "Sin pagos"}
                    message={filtered ? "Ningún pago coincide con los filtros." : "Todavía no se registró ningún pago."}
                    action={
                      filtered ? undefined : (
                        <Button type="button" variant="outline" onClick={() => setRegisterOpen(true)}>
                          Registrar el primero
                        </Button>
                      )
                    }
                  />
                }
              />
              {totalElements > 0 && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {totalElements} {totalElements === 1 ? "pago" : "pagos"} en total
                </p>
              )}
              <Pager page={page} totalPages={totalPages} onPageChange={setPage} disabled={isPlaceholderData} className="mt-0" />
            </>
          )}
        </CardContent>
      </GlassCard>

      <RegisterPaymentDialog
        open={registerOpen}
        onOpenChange={setRegisterOpen}
        initialEstablishmentId={filters.establishmentId}
        onReceiptUploadFailed={paymentActions.openUploadReceipt}
      />
      {paymentActions.dialogs}
    </div>
  );
}
