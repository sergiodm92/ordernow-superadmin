"use client";

import { useRef, useState, type FormEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useRejectPaymentClaim } from "../hooks/useBilling";
import type { PaymentClaim } from "../types/billing";
import { isPaymentClaimClosedError, paymentClaimErrorMessage } from "../utils/billingErrors";
import { claimEstablishmentName } from "../utils/billingFormat";
import { CLAIM_REJECT_REASON_MAX_LENGTH, validateReason } from "../validations/grantValidation";
import { PaymentClaimSummary } from "./PaymentClaimSummary";
import { ReasonField } from "./ReasonField";
import { PaymentClaimReceiptDialog } from "./ReceiptDialog";

interface RejectPaymentClaimDialogProps {
  /** The receipt to reject (PENDING). Kept while the dialog fades out. */
  claim: PaymentClaim | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Rejects a receipt a restaurant sent, with a reason its administrators read on their billing screen (they get no
 * email). Nothing is registered and the restaurant stays where it is; it can send another receipt.
 */
export function RejectPaymentClaimDialog({ claim, open, onOpenChange }: RejectPaymentClaimDialogProps) {
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [claimClosed, setClaimClosed] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const submitting = useRef(false);
  const reject = useRejectPaymentClaim();

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setReason("");
      setReasonError(undefined);
      setSubmitError(null);
      setClaimClosed(false);
      setReceiptOpen(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!claim || submitting.current || claimClosed) return;
    const problem = validateReason(reason, CLAIM_REJECT_REASON_MAX_LENGTH);
    setReasonError(problem);
    if (problem) return;

    submitting.current = true;
    setSubmitError(null);
    try {
      await reject.mutateAsync({ claimId: claim.id, reason: reason.trim() });
    } catch (error) {
      setSubmitError(paymentClaimErrorMessage(error) ?? null);
      if (isPaymentClaimClosedError(error)) setClaimClosed(true);
      return;
    } finally {
      submitting.current = false;
    }
    toast.success(`Comprobante de ${claimEstablishmentName(claim)} rechazado. El restaurante verá el motivo en su pantalla de pago.`);
    handleOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Rechazar el comprobante"
      description={claim ? `Comprobante de ${claimEstablishmentName(claim)}` : undefined}
      onSubmit={handleSubmit}
      submitLabel="Rechazar comprobante"
      isSubmitting={reject.isPending}
      submitDisabled={!claim || claimClosed}
      noValidate
      className="sm:max-w-xl"
    >
      <InlineNotice tone="warning" icon={AlertTriangle} role="note">
        <ul className="list-disc space-y-1 pl-4">
          <li>No se registra ningún pago y el restaurante sigue como está: si estaba bloqueado, sigue bloqueado.</li>
          <li>El dueño ve el motivo en su pantalla de pago (no se le manda un email) y puede mandar otro comprobante.</li>
        </ul>
      </InlineNotice>

      {claim && <PaymentClaimSummary claim={claim} onViewReceipt={() => setReceiptOpen(true)} />}

      <ReasonField
        id="reject-claim-reason"
        label="Motivo"
        value={reason}
        onChange={(value) => {
          setReason(value);
          setReasonError(undefined);
        }}
        error={reasonError}
        disabled={reject.isPending || claimClosed}
        maxLength={CLAIM_REJECT_REASON_MAX_LENGTH}
        placeholder="Ej.: El monto transferido no coincide con el del plan"
        hint="El dueño y los administradores del restaurante leen este motivo tal como lo escribas: explícales qué falta o qué tienen que corregir."
      />

      {submitError && (
        <InlineNotice tone="warning" role="alert">
          {submitError}
        </InlineNotice>
      )}

      <PaymentClaimReceiptDialog claim={claim} open={receiptOpen} onOpenChange={setReceiptOpen} />
    </FormDialog>
  );
}
