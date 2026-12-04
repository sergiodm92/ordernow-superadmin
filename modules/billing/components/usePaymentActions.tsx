"use client";

import { useState, type ReactNode } from "react";
import { Ban, FileText, Upload } from "lucide-react";
import { RowActionButton } from "@/components/common/DataTable";
import type { BillingPayment } from "../types/billing";
import { ReceiptDialog } from "./ReceiptDialog";
import { UploadReceiptDialog } from "./UploadReceiptDialog";
import { VoidPaymentDialog } from "./VoidPaymentDialog";

/** Only a payment registered by hand takes a receipt, and not once it is voided. */
export const canUploadReceipt = (payment: BillingPayment): boolean => payment.source === "MANUAL" && payment.status !== "VOIDED";

/** Only a manual payment that still counts can be voided: the voiding is final. */
export const canVoidPayment = (payment: BillingPayment): boolean => payment.source === "MANUAL" && payment.status === "COMPLETED";

export interface PaymentActions {
  /** The buttons of one row: view receipt, upload or replace it, void. */
  renderActions: (payment: BillingPayment) => ReactNode;
  /** The three dialogs the buttons open. Render them once, next to the table. */
  dialogs: ReactNode;
  /** Opens the upload dialog for a payment (the retry after a receipt failed to go up with its payment). */
  openUploadReceipt: (payment: BillingPayment) => void;
}

/**
 * The row actions of a payments table and the dialogs behind them, shared by the payments page and the
 * subscription tab of a restaurant. What each dialog was opened with is kept while it fades out.
 */
export const usePaymentActions = (): PaymentActions => {
  const [receiptTarget, setReceiptTarget] = useState<BillingPayment | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [uploadTarget, setUploadTarget] = useState<BillingPayment | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<BillingPayment | null>(null);
  const [voidOpen, setVoidOpen] = useState(false);

  const openUploadReceipt = (payment: BillingPayment) => {
    setUploadTarget(payment);
    setUploadOpen(true);
  };

  const renderActions = (payment: BillingPayment) => (
    <>
      {payment.receipt && (
        <RowActionButton
          label={`Ver el comprobante del pago de ${payment.establishmentName ?? "este restaurante"}`}
          icon={FileText}
          onClick={() => {
            setReceiptTarget(payment);
            setReceiptOpen(true);
          }}
        />
      )}
      {canUploadReceipt(payment) && (
        <RowActionButton
          label={`${payment.receipt ? "Reemplazar" : "Subir"} el comprobante del pago de ${payment.establishmentName ?? "este restaurante"}`}
          icon={Upload}
          onClick={() => openUploadReceipt(payment)}
        />
      )}
      {canVoidPayment(payment) && (
        <RowActionButton
          label={`Anular el pago de ${payment.establishmentName ?? "este restaurante"}`}
          icon={Ban}
          tone="danger"
          onClick={() => {
            setVoidTarget(payment);
            setVoidOpen(true);
          }}
        />
      )}
    </>
  );

  const dialogs = (
    <>
      <ReceiptDialog payment={receiptTarget} open={receiptOpen} onOpenChange={setReceiptOpen} />
      <UploadReceiptDialog payment={uploadTarget} open={uploadOpen} onOpenChange={setUploadOpen} />
      <VoidPaymentDialog payment={voidTarget} open={voidOpen} onOpenChange={setVoidOpen} />
    </>
  );

  return { renderActions, dialogs, openUploadReceipt };
};
