"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarX2, FileClock, Gift, Plus, Receipt, Tag, WalletCards } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { InlineNotice } from "@/components/common/InlineNotice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DetailCard, KeyValueList } from "@/modules/admin/components/establishments/detail/DetailCard";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import { useEstablishmentBilling, useEstablishmentPendingClaim } from "../hooks/useBilling";
import type { SubscriptionGrant } from "../types/billing";
import { paymentClaimsPath } from "../utils/billingFilters";
import { formatDate, formatDateTime, formatMoney, formatPeriod } from "../utils/billingFormat";
import {
  entitlementSourceLabel,
  entitlementStateHelp,
  grantBenefitLabel,
  planTypeLabel,
} from "../utils/billingLabels";
import { EntitlementPill, GrantStatePill } from "./BillingPills";
import { CreateGrantDialog } from "./CreateGrantDialog";
import { PaymentsTable } from "./PaymentsTable";
import { RegisterPaymentDialog } from "./RegisterPaymentDialog";
import { RevokeGrantDialog } from "./RevokeGrantDialog";
import { usePaymentActions } from "./usePaymentActions";

export const PAYMENTS_PATH = "/dashboard/payments";
export const GRANTS_PATH = "/dashboard/grants";

function TabSkeleton() {
  return (
    <div role="status" aria-label="Cargando la suscripción" className="grid gap-4 lg:grid-cols-2">
      <Skeleton className="h-56 w-full" />
      <Skeleton className="h-56 w-full" />
      <Skeleton className="h-40 w-full lg:col-span-2" />
    </div>
  );
}

interface EstablishmentSubscriptionTabProps {
  establishmentId: number;
}

/**
 * "Suscripción": where ONE restaurant stands with its plan (the entitlement and until when it is covered), its
 * running and scheduled grants, what a payment registered now would cost and its latest payments, with shortcuts
 * to register a payment or give a grant with this restaurant already chosen. It is the restaurant's own
 * subscription, apart from "Configuración y pagos" (the online payment gateways of its orders). When it is cancelled
 * ("no renovar", from the owner app) and it has not ended, the card says so with the day it ends: the exclusive end,
 * the day it locks, printed like every other date of the billing. A backend that does not send `cancellation` shows
 * nothing about it. When the restaurant sent the receipt of a transfer that waits for a review, the card says so with a
 * link to "Comprobantes" (filtered by this restaurant), where it is confirmed or rejected.
 */
export function EstablishmentSubscriptionTab({ establishmentId }: EstablishmentSubscriptionTabProps) {
  const billingQuery = useEstablishmentBilling(establishmentId);
  // Silent: a backend without receipts (or a failure) simply shows no notice.
  const pendingClaim = useEstablishmentPendingClaim(establishmentId).data ?? null;
  const paymentActions = usePaymentActions();

  const [registerOpen, setRegisterOpen] = useState(false);
  const [grantOpen, setGrantOpen] = useState(false);
  // The grant picked is kept while the dialog fades out, so its text does not blank mid-animation.
  const [revokeTarget, setRevokeTarget] = useState<SubscriptionGrant | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);

  const billing = billingQuery.data;

  if (!billing) {
    if (billingQuery.isError) {
      const notFound = getApiErrorStatus(billingQuery.error) === 404;
      return (
        <ErrorState
          message={notFound ? "El servidor no encontró este restaurante." : "No se pudo cargar la suscripción del restaurante."}
          onRetry={() => billingQuery.refetch()}
        />
      );
    }
    return <TabSkeleton />;
  }

  const { entitlement, grants, payments, quote } = billing;
  const locked = entitlement.state === "LOCKED";
  const cancellation = billing.cancellation ?? null;

  const shortcuts = (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="brand" size="sm" onClick={() => setRegisterOpen(true)}>
        <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
        Registrar pago
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={() => setGrantOpen(true)}>
        <Gift className="mr-1.5 h-4 w-4" aria-hidden="true" />
        Dar bonificación
      </Button>
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <DetailCard title="Estado de la suscripción" icon={WalletCards} actions={shortcuts}>
        <div className="flex flex-wrap items-center gap-2">
          <EntitlementPill state={entitlement.state} />
          <span className="text-sm text-zinc-600 dark:text-zinc-400">{entitlementStateHelp(entitlement.state)}</span>
        </div>
        {pendingClaim && (
          <InlineNotice tone="warning" role="status" icon={FileClock}>
            <p className="font-medium">El restaurante mandó un comprobante de transferencia el {formatDateTime(pendingClaim.submittedAt)} que espera revisión.</p>
            <p>
              Confírmalo o recházalo desde Comprobantes. Si registras el pago a mano, quedaría duplicado al confirmar el comprobante.{" "}
              <Link
                href={paymentClaimsPath(establishmentId)}
                className="font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
              >
                Revisar el comprobante
              </Link>
            </p>
          </InlineNotice>
        )}
        {cancellation && (
          <InlineNotice tone="warning" role="note" icon={CalendarX2}>
            <p className="font-medium">La suscripción está cancelada. Termina el {formatDate(cancellation.endsAt)}.</p>
            <p>
              Hasta entonces no se le pide ningún pago. El dueño puede volver a suscribirse desde su panel antes de esa fecha; si registrás un pago o
              una bonificación que cubra después de esa fecha, la cancelación se anula.
            </p>
          </InlineNotice>
        )}
        {locked && (
          <InlineNotice tone="warning" role="note">
            No tiene pagos, suscripción ni bonificación vigentes. Sigue bloqueado hasta que registres un pago, confirmes un comprobante que mande o le
            des meses gratis.
          </InlineNotice>
        )}
        <KeyValueList
          items={[
            { label: "Plan", value: entitlement.planType ? planTypeLabel(entitlement.planType) : null },
            {
              label: "Cubierto hasta",
              value: locked ? null : entitlement.coveredUntil ? formatDate(entitlement.coveredUntil) : "Sin fecha de fin (lo renueva un proveedor)",
            },
            { label: "Origen", value: entitlement.source ? entitlementSourceLabel(entitlement.source) : null },
            { label: "Dueño", value: billing.ownerEmail },
          ]}
        />
      </DetailCard>

      <DetailCard
        title="Bonificaciones vigentes y programadas"
        icon={Gift}
        actions={
          <Link
            href={GRANTS_PATH}
            className="rounded-sm text-sm font-medium text-brand-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:text-brand-lighter"
          >
            Ver todas
          </Link>
        }
      >
        {grants.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">No tiene bonificaciones vigentes ni programadas.</p>
        ) : (
          <ul aria-label="Bonificaciones del restaurante" className="divide-y divide-zinc-200/70 dark:divide-white/10">
            {grants.map((grant) => (
              <li key={grant.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-zinc-900 dark:text-white">{grantBenefitLabel(grant)}</span>
                    <GrantStatePill state={grant.state} />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Revocar la bonificación: ${grantBenefitLabel(grant)}`}
                    onClick={() => {
                      setRevokeTarget(grant);
                      setRevokeOpen(true);
                    }}
                  >
                    Revocar
                  </Button>
                </div>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{formatPeriod(grant.startsAt, grant.endsAt)}</p>
                <p className="text-sm text-zinc-600 [overflow-wrap:anywhere] dark:text-zinc-400">{grant.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </DetailCard>

      <DetailCard title="Cotización" icon={Tag}>
        <ul aria-label="Precios de lista" className="divide-y divide-zinc-200/70 text-sm dark:divide-white/10">
          {quote.prices.map((price) => (
            <li key={price.planType} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="text-zinc-900 dark:text-white">{price.displayName || planTypeLabel(price.planType)}</span>
              <span className="text-zinc-600 dark:text-zinc-400">
                {price.monthlyPriceArs == null ? "Sin precio" : `${formatMoney(price.monthlyPriceArs, "ARS")} por mes`}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {quote.discount
            ? `Un pago registrado ahora lleva ${quote.discount.discountPercent} % de descuento por una bonificación vigente.`
            : "Un pago registrado ahora no lleva descuento."}
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Un pago registrado ahora empezaría el {formatDate(quote.nextPeriodStart)}.
        </p>
      </DetailCard>

      <DetailCard
        title="Últimos pagos"
        icon={Receipt}
        className="lg:col-span-2"
        actions={
          <Link
            href={PAYMENTS_PATH}
            className="rounded-sm text-sm font-medium text-brand-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:text-brand-lighter"
          >
            Ver todos los pagos
          </Link>
        }
      >
        <PaymentsTable
          payments={payments}
          showEstablishment={false}
          actions={paymentActions.renderActions}
          emptyState={<EmptyState icon={Receipt} message="Todavía no se registró ningún pago de este restaurante." />}
        />
        {payments.length > 0 && <p className="text-xs text-zinc-500 dark:text-zinc-400">Se muestran los últimos 10 pagos registrados a mano.</p>}
      </DetailCard>

      <RegisterPaymentDialog
        open={registerOpen}
        onOpenChange={setRegisterOpen}
        initialEstablishmentId={establishmentId}
        onReceiptUploadFailed={paymentActions.openUploadReceipt}
      />
      <CreateGrantDialog open={grantOpen} onOpenChange={setGrantOpen} initialEstablishmentIds={[establishmentId]} />
      <RevokeGrantDialog grant={revokeTarget} open={revokeOpen} onOpenChange={setRevokeOpen} />
      {paymentActions.dialogs}
    </div>
  );
}
