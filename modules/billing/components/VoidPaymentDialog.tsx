"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useVoidPayment } from "../hooks/useBilling";
import type { BillingPayment } from "../types/billing";
import { billingErrorMessage } from "../utils/billingErrors";
import { describePayment, formatPeriod } from "../utils/billingFormat";
import { validateReason } from "../validations/grantValidation";
import { ReasonField } from "./ReasonField";

interface VoidPaymentDialogProps {
  /** The payment to void. Kept while the dialog fades out. */
  payment: BillingPayment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Voids a payment registered by mistake. It needs a reason, which the restaurant's administrators will read. */
export function VoidPaymentDialog({ payment, open, onOpenChange }: VoidPaymentDialogProps) {
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const voidPayment = useVoidPayment();

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setReason("");
      setReasonError(undefined);
      setSubmitError(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!payment) return;
    const problem = validateReason(reason);
    setReasonError(problem);
    if (problem) return;

    setSubmitError(null);
    try {
      await voidPayment.mutateAsync({ paymentId: payment.id, reason: reason.trim() });
    } catch (error) {
      setSubmitError(billingErrorMessage(error) ?? null);
      return;
    }
    toast.success("Pago anulado");
    handleOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Anular el pago"
      description={payment ? `${describePayment(payment)} · período ${formatPeriod(payment.periodStart, payment.periodEnd)}` : undefined}
      onSubmit={handleSubmit}
      submitLabel="Anular pago"
      isSubmitting={voidPayment.isPending}
      noValidate
    >
      <InlineNotice tone="warning" icon={AlertTriangle} role="note">
        <ul className="list-disc space-y-1 pl-4">
          <li>
            Un pago anulado deja de cubrir al restaurante: su cobertura se recalcula con los pagos que quedan. Los pagos registrados después de
            este conservan sus propias fechas, así que el restaurante puede quedar bloqueado hasta que empiece el siguiente.
          </li>
          <li>La anulación es definitiva. Si el pago era correcto, tendrás que registrarlo de nuevo. La fila y su comprobante quedan como registro.</li>
        </ul>
      </InlineNotice>
      <ReasonField
        id="void-payment-reason"
        label="Motivo"
        value={reason}
        onChange={(value) => {
          setReason(value);
          setReasonError(undefined);
        }}
        error={reasonError}
        disabled={voidPayment.isPending}
        placeholder="Ej.: Se registró dos veces la misma transferencia"
        hint="Los administradores del restaurante leen este motivo en su historial de facturación: escríbelo pensando en ellos. Quién anula el pago no se les muestra."
      />
      {submitError && (
        <InlineNotice tone="warning" role="alert">
          {submitError}
        </InlineNotice>
      )}
    </FormDialog>
  );
}
