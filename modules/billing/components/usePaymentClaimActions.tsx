"use client";

import { useState, type ReactNode } from "react";
import { CircleCheck, CircleX, FileText } from "lucide-react";
import { RowActionButton } from "@/components/common/DataTable";
import type { PaymentClaim } from "../types/billing";
import { claimEstablishmentName } from "../utils/billingFormat";
import { ConfirmPaymentClaimDialog } from "./ConfirmPaymentClaimDialog";
import { PaymentClaimReceiptDialog } from "./ReceiptDialog";
import { RejectPaymentClaimDialog } from "./RejectPaymentClaimDialog";

export interface PaymentClaimActions {
  /** The buttons of one row: view the receipt (any status); confirm and reject (only a PENDING one). */
  renderActions: (claim: PaymentClaim) => ReactNode;
  /** The three dialogs the buttons open. Render them once, next to the table. */
  dialogs: ReactNode;
}

/** The row actions of the receipts table and the dialogs behind them. What each dialog was opened with is kept while it fades out. */
export const usePaymentClaimActions = (): PaymentClaimActions => {
  const [receiptTarget, setReceiptTarget] = useState<PaymentClaim | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<PaymentClaim | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<PaymentClaim | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);

  const renderActions = (claim: PaymentClaim) => {
    const name = claimEstablishmentName(claim);
    return (
      <>
        <RowActionButton
          label={`Ver el comprobante de ${name}`}
          icon={FileText}
          onClick={() => {
            setReceiptTarget(claim);
            setReceiptOpen(true);
          }}
        />
        {claim.status === "PENDING" && (
          <>
            <RowActionButton
              label={`Confirmar el pago de ${name}`}
              icon={CircleCheck}
              tone="edit"
              onClick={() => {
                setConfirmTarget(claim);
                setConfirmOpen(true);
              }}
            />
            <RowActionButton
              label={`Rechazar el comprobante de ${name}`}
              icon={CircleX}
              tone="danger"
              onClick={() => {
                setRejectTarget(claim);
                setRejectOpen(true);
              }}
            />
          </>
        )}
      </>
    );
  };

  const dialogs = (
    <>
      <PaymentClaimReceiptDialog claim={receiptTarget} open={receiptOpen} onOpenChange={setReceiptOpen} />
      <ConfirmPaymentClaimDialog claim={confirmTarget} open={confirmOpen} onOpenChange={setConfirmOpen} />
      <RejectPaymentClaimDialog claim={rejectTarget} open={rejectOpen} onOpenChange={setRejectOpen} />
    </>
  );

  return { renderActions, dialogs };
};
