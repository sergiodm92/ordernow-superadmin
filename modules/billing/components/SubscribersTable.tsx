"use client";

import { useMemo, type ReactNode } from "react";
import { BrandChip } from "@/components/common/BrandChip";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { cn } from "@/lib/utils";
import type { Subscriber } from "../types/billing";
import { formatDay, formatMoney } from "../utils/billingFormat";
import { planTypeLabel } from "../utils/billingLabels";
import { daysUntil, nextDateOf, relativeDaysLabel, standingOf } from "../utils/subscribers";
import { SubscriberStandingPill } from "./BillingPills";

const EMPTY = <span className="text-zinc-500 dark:text-zinc-400">—</span>;
const MUTED = "text-xs text-zinc-500 dark:text-zinc-400";

/** The date a payment is due (or the plan ends) and how far it is: late ones in red. */
const NextDateCell = ({ subscriber, now }: { subscriber: Subscriber; now: Date }) => {
  const next = nextDateOf(subscriber);
  if (next.kind === "none") return EMPTY;
  const days = daysUntil(next.at, now);
  return (
    <div>
      <div className="whitespace-nowrap">
        {next.kind === "ends" ? "Termina el " : ""}
        {formatDay(next.at)}
      </div>
      {days !== null && <div className={cn(MUTED, days < 0 && "font-medium text-red-700 dark:text-red-400")}>{relativeDaysLabel(days)}</div>}
    </div>
  );
};

const buildColumns = (now: Date): DataTableColumn<Subscriber>[] => [
  {
    key: "establishment",
    label: "Restaurante",
    render: (subscriber) => (
      <div className="min-w-0">
        <div className="font-medium text-zinc-900 dark:text-white">{subscriber.establishmentName}</div>
        <div className={MUTED}>{subscriber.ownerName}</div>
        <div className={MUTED}>
          <BreakableEmail email={subscriber.ownerEmail} />
        </div>
      </div>
    ),
  },
  { key: "plan", label: "Plan", render: (subscriber) => (subscriber.planType ? planTypeLabel(subscriber.planType) : EMPTY) },
  {
    key: "standing",
    label: "Estado",
    render: (subscriber) => (
      <div className="flex flex-col items-start gap-1">
        <SubscriberStandingPill standing={standingOf(subscriber)} />
        {subscriber.pendingClaim && (
          <BrandChip title="Su dueño mandó un comprobante de transferencia que todavía no se revisó: el pago puede estar en camino">
            Comprobante por revisar
          </BrandChip>
        )}
      </div>
    ),
  },
  { key: "next", label: "Próximo pago", render: (subscriber) => <NextDateCell subscriber={subscriber} now={now} /> },
  {
    key: "amountDue",
    label: "A cobrar",
    className: "whitespace-nowrap font-medium text-zinc-900 dark:text-white",
    // Never a made-up 0: no amount means nothing is due, or the plan has no price in pesos yet
    render: (subscriber) => (subscriber.amountDue === null ? EMPTY : formatMoney(subscriber.amountDue, "ARS")),
  },
  {
    key: "lastPayment",
    label: "Último pago",
    render: (subscriber) =>
      subscriber.lastPayment ? (
        <div>
          <div className="whitespace-nowrap">{formatDay(subscriber.lastPayment.paidAt)}</div>
          <div className={MUTED}>{formatMoney(subscriber.lastPayment.amount, subscriber.lastPayment.currency)}</div>
        </div>
      ) : (
        <span className="text-zinc-500 dark:text-zinc-400">Sin pagos</span>
      ),
  },
];

interface SubscribersTableProps {
  subscribers: Subscriber[];
  isLoading?: boolean;
  /** Opens the detail of the restaurant (a click or Enter on the row). */
  onOpen: (subscriber: Subscriber) => void;
  /** What shows when there are no rows. */
  emptyState: ReactNode;
  /** The moment the "in 3 days" lines count from. Defaults to when the rows arrived. */
  now?: Date;
}

/** The restaurants as a table: who is paid up, who is late, who left, with what is owed and the latest payment. */
export const SubscribersTable = ({ subscribers, isLoading, onOpen, emptyState, now }: SubscribersTableProps) => {
  // A new list means a new read: the relative dates count from then
  const arrivedAt = useMemo(() => new Date(), [subscribers]);
  const columns = useMemo(() => buildColumns(now ?? arrivedAt), [now, arrivedAt]);
  return (
    <DataTable
      data={subscribers}
      columns={columns}
      rowKey={(subscriber) => subscriber.establishmentId}
      isLoading={isLoading}
      emptyState={emptyState}
      onRowClick={onOpen}
      rowLabel={(subscriber) => `Ver el detalle de ${subscriber.establishmentName}`}
    />
  );
};
