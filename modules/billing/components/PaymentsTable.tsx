"use client";

import type { ReactNode } from "react";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import type { BillingPayment } from "../types/billing";
import { formatMoney, formatDay, formatPeriod, paymentDate } from "../utils/billingFormat";
import { paymentMethodLabel, paymentSourceLabel, planTypeLabel } from "../utils/billingLabels";
import { DiscountChip, PaymentStatusPill, ReceiptIndicator } from "./BillingPills";

const EMPTY = <span className="text-zinc-500 dark:text-zinc-400">—</span>;

/** The list price, struck through when a discount made the payment cheaper. Both are read by a screen reader. */
const ListPrice = ({ payment }: { payment: BillingPayment }) => {
  if (payment.listAmount == null) return EMPTY;
  const price = formatMoney(payment.listAmount, payment.currency);
  if (payment.discountPercent == null) return <>{price}</>;
  return (
    <>
      <span className="sr-only">Precio de lista tachado: </span>
      <s className="text-zinc-500 dark:text-zinc-400">{price}</s>
    </>
  );
};

const buildColumns = (showEstablishment: boolean): DataTableColumn<BillingPayment>[] => {
  const columns: DataTableColumn<BillingPayment>[] = [];

  if (showEstablishment) {
    columns.push(
      {
        key: "establishment",
        label: "Restaurante",
        render: (payment) =>
          payment.establishmentName ? (
            <span className="font-medium text-zinc-900 dark:text-white">{payment.establishmentName}</span>
          ) : (
            // A Stripe or Mercado Pago payment is recorded for the owner's subscription and names no restaurant.
            <span className="text-zinc-500 dark:text-zinc-400">Sin restaurante</span>
          ),
      },
      {
        key: "owner",
        label: "Dueño",
        render: (payment) => (payment.ownerEmail ? <BreakableEmail email={payment.ownerEmail} /> : EMPTY),
      }
    );
  }

  columns.push(
    { key: "plan", label: "Plan", render: (payment) => (payment.planType ? planTypeLabel(payment.planType) : EMPTY) },
    {
      key: "period",
      label: "Período cubierto",
      className: "whitespace-nowrap",
      render: (payment) => formatPeriod(payment.periodStart, payment.periodEnd),
    },
    { key: "listAmount", label: "Precio de lista", className: "whitespace-nowrap", render: (payment) => <ListPrice payment={payment} /> },
    { key: "discount", label: "Descuento", render: (payment) => <DiscountChip percent={payment.discountPercent} source={payment.discountSource} /> },
    {
      key: "amount",
      label: "Cobrado",
      className: "whitespace-nowrap font-medium text-zinc-900 dark:text-white",
      render: (payment) => formatMoney(payment.amount, payment.currency),
    },
    {
      key: "method",
      label: "Método",
      // A provider payment has no method: the provider is the how.
      render: (payment) => (payment.method ? paymentMethodLabel(payment.method) : paymentSourceLabel(payment.source)),
    },
    { key: "paidAt", label: "Fecha de pago", className: "whitespace-nowrap", render: (payment) => formatDay(paymentDate(payment)) },
    { key: "status", label: "Estado", render: (payment) => <PaymentStatusPill status={payment.status} /> },
    { key: "receipt", label: "Comprobante", render: (payment) => <ReceiptIndicator receipt={payment.receipt} /> }
  );

  return columns;
};

interface PaymentsTableProps {
  payments: BillingPayment[];
  isLoading?: boolean;
  /** Restaurant and owner columns: the list of the platform has them, the tab of one restaurant does not. */
  showEstablishment?: boolean;
  /** What shows when there are no payments. */
  emptyState: ReactNode;
  /** The buttons of a row (see `usePaymentActions`). */
  actions?: (payment: BillingPayment) => ReactNode;
}

/** The payments as a table: who paid, for what period, at what price and discount, how and with which receipt. */
export const PaymentsTable = ({ payments, isLoading, showEstablishment = true, emptyState, actions }: PaymentsTableProps) => (
  <DataTable
    data={payments}
    columns={buildColumns(showEstablishment)}
    rowKey={(payment) => payment.id}
    isLoading={isLoading}
    emptyState={emptyState}
    actions={actions}
  />
);
