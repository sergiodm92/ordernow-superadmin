"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePaymentClaimReceipt, useReceipt } from "../hooks/useBilling";
import type { BillingPayment, PaymentClaim } from "../types/billing";
import { describePayment, formatDay } from "../utils/billingFormat";
import { formatFileSize } from "../utils/receiptFile";
import { ReceiptViewer } from "./ReceiptViewer";

interface ReceiptDialogProps {
  /** The payment whose receipt is shown. Kept while the dialog fades out. */
  payment: BillingPayment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Shows the receipt of a payment (see `ReceiptViewer` for how the file is fetched and shown). */
export function ReceiptDialog({ payment, open, onOpenChange }: ReceiptDialogProps) {
  const receipt = useReceipt(open && payment ? payment.id : null);
  const meta = payment?.receipt;
  // Shown on screen only: it is what the sender called the file.
  const fileName = meta?.fileName ?? "comprobante";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Comprobante del pago</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {payment ? describePayment(payment) : "Comprobante"}
            {meta ? ` · ${fileName} (${formatFileSize(meta.sizeBytes)}), subido el ${formatDay(meta.uploadedAt)}` : ""}
          </DialogDescription>
        </DialogHeader>
        <ReceiptViewer receipt={receipt} fileName={fileName} downloadId={payment?.id ?? "pago"} of="payment" />
      </DialogContent>
    </Dialog>
  );
}

interface PaymentClaimReceiptDialogProps {
  /** The receipt a restaurant sent. Kept while the dialog fades out. */
  claim: PaymentClaim | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Shows the receipt of a transfer a restaurant sent, in any status (a confirmed one is also its payment's). */
export function PaymentClaimReceiptDialog({ claim, open, onOpenChange }: PaymentClaimReceiptDialogProps) {
  const receipt = usePaymentClaimReceipt(open && claim ? claim.id : null);
  const fileName = claim?.receipt.fileName ?? "comprobante";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Comprobante de la transferencia</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {claim
              ? `${claim.establishmentName ?? `Restaurante ${claim.establishmentId}`} · ${fileName} (${formatFileSize(claim.receipt.sizeBytes)}), enviado el ${formatDay(claim.submittedAt)}`
              : "Comprobante"}
          </DialogDescription>
        </DialogHeader>
        <ReceiptViewer receipt={receipt} fileName={fileName} downloadId={claim?.id ?? "comprobante"} of="claim" />
      </DialogContent>
    </Dialog>
  );
}
