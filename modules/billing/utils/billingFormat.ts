import { formatDate, formatMoney } from "@/modules/admin/utils/establishmentDetail";
import type { BillingPayment } from "../types/billing";

export { formatDate, formatMoney };

/** "04/12/2026" in the browser's time zone, or "—" without a (valid) date. Short, for table cells. */
export const formatDay = (iso: string | null | undefined): string => {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
};

/** "04/12/2026 - 04/03/2027": the period a payment or a grant covers. The end day is the first one NOT covered. */
export const formatPeriod = (start: string | null | undefined, end: string | null | undefined): string => {
  if (!start && !end) return "—";
  return `${formatDay(start)} - ${formatDay(end)}`;
};

/** When the money arrived; a provider payment has no `paidAt`, so the day it was recorded stands in. */
export const paymentDate = (payment: Pick<BillingPayment, "paidAt" | "createdAt">): string | null => payment.paidAt ?? payment.createdAt;

/** "Pago de $ 126.000,00 de La Parrilla": what the dialogs say about the payment they act on. */
export const describePayment = (payment: Pick<BillingPayment, "amount" | "currency" | "establishmentName">): string => {
  const amount = formatMoney(payment.amount, payment.currency);
  return payment.establishmentName ? `Pago de ${amount} de ${payment.establishmentName}` : `Pago de ${amount}`;
};
