"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { FileClock } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { FormField } from "@/components/common/FormField";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useEstablishmentBilling, useEstablishmentPendingClaim, useRegisterPayment, useUploadReceipt } from "../hooks/useBilling";
import type { BillingPayment } from "../types/billing";
import { billingErrorMessage } from "../utils/billingErrors";
import { paymentClaimsPath } from "../utils/billingFilters";
import { toRegisterPaymentBody } from "../validations/registerPaymentValidation";
import { EstablishmentPicker } from "./EstablishmentPicker";
import { PaymentTermsFields, QuoteLoadStatus } from "./PaymentTermsFields";
import { ReceiptFileField } from "./ReceiptFileField";
import { usePaymentForm } from "./usePaymentForm";

interface RegisterPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A restaurant already chosen (the shortcut of its page). The admin can still pick another. */
  initialEstablishmentId?: number | null;
  /** The payment was saved but its receipt could not be uploaded: the toast offers "Subir de nuevo", which calls this so the page opens its upload dialog. */
  onReceiptUploadFailed?: (payment: BillingPayment) => void;
}

/**
 * "Registrar pago": records money received in cash or by transfer for ONE restaurant, with an optional receipt
 * that goes up right after the payment is saved. The terms (plan, months, amount from the quote...) are the ones
 * of `usePaymentForm`, shared with "Confirmar pago".
 */
export function RegisterPaymentDialog({ open, onOpenChange, initialEstablishmentId = null, onReceiptUploadFailed }: RegisterPaymentDialogProps) {
  // undefined = not touched yet: follows `initialEstablishmentId`.
  const [establishmentChoice, setEstablishmentChoice] = useState<number | null | undefined>(undefined);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const register = useRegisterPayment();
  const uploadReceipt = useUploadReceipt();
  // One flag for the whole sequence (register, then the receipt): the buttons stay disabled in between.
  const [isSubmitting, setIsSubmitting] = useState(false);

  const establishmentId = establishmentChoice === undefined ? initialEstablishmentId : establishmentChoice;
  const billingQuery = useEstablishmentBilling(establishmentId, open);
  const billing = billingQuery.data;
  const terms = usePaymentForm(establishmentId, billing);
  // A restaurant that sent a receipt waits for it to be confirmed: registering the same money here too would record it
  // twice. Said, not blocked (the receipt may be for another transfer).
  const pendingClaim = useEstablishmentPendingClaim(establishmentId, open).data ?? null;

  const reset = () => {
    setEstablishmentChoice(undefined);
    terms.reset();
    setFile(null);
    setFileError(undefined);
    setSubmitError(null);
  };

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) reset();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // A second submit while the first is in flight would register the payment twice (there is no idempotency key).
    if (isSubmitting) return;
    if (!terms.validate()) return;

    setSubmitError(null);
    setIsSubmitting(true);
    try {
      let payment: BillingPayment;
      try {
        payment = await register.mutateAsync(toRegisterPaymentBody(terms.form, terms.now));
      } catch (error) {
        // A refusal the panel words (a provider bills the owner, the plan has no price) is shown in the dialog;
        // any other failure was already toasted by the interceptor. Nothing was saved: the form stays as it is.
        setSubmitError(billingErrorMessage(error) ?? null);
        return;
      }

      // From here the payment EXISTS. Whatever happens to the receipt, the payment is kept and the dialog closes.
      if (file) {
        try {
          // silent: the toast below tells the failure, so the interceptor must not add a second one.
          await uploadReceipt.mutateAsync({ paymentId: payment.id, file, silent: true });
          toast.success("Pago registrado con su comprobante");
        } catch (error) {
          const reasonText = billingErrorMessage(error);
          toast.error(
            `El pago quedó registrado, pero el comprobante no se pudo subir${reasonText ? `: ${reasonText}` : "."} Puedes subirlo de nuevo desde la fila del pago.`,
            onReceiptUploadFailed
              ? { duration: 15000, action: { label: "Subir de nuevo", onClick: () => onReceiptUploadFailed(payment) } }
              : { duration: 15000 }
          );
        }
      } else {
        toast.success("Pago registrado");
      }
      handleOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Without a restaurant the button stays on, so that submitting says what is missing.
  const submitDisabled = terms.planWithoutPrice || terms.planMissing || (establishmentId !== null && billingQuery.isPending);

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Registrar pago"
      description="Registra el dinero que recibiste en efectivo o por transferencia. El restaurante queda cubierto por el plan y los meses que elijas."
      onSubmit={handleSubmit}
      submitLabel="Registrar pago"
      isSubmitting={isSubmitting}
      submitDisabled={submitDisabled}
      noValidate
      className="sm:max-w-xl"
    >
      <InlineNotice tone="info" role="note">
        <p>
          Al registrarlo, el dueño recibe un email con el detalle (monto, plan, período, referencia). Registrarlo dos veces le manda dos, y un
          monto mal escrito también le llega.
        </p>
        <p className="mt-1">
          Registrar dos veces el mismo pago lo duplica. Si te equivocas, anula el que sobra desde la lista de pagos: anular no le manda otro email.
        </p>
      </InlineNotice>

      <FormField
        label="Restaurante"
        htmlFor="register-payment-establishment"
        error={terms.errors.establishmentId}
        errorId="register-payment-establishment-error"
      >
        <EstablishmentPicker
          id="register-payment-establishment"
          value={establishmentId}
          disabled={isSubmitting}
          aria-invalid={terms.errors.establishmentId ? true : undefined}
          aria-describedby={terms.errors.establishmentId ? "register-payment-establishment-error" : undefined}
          onChange={(id) => {
            setEstablishmentChoice(id);
            // Each restaurant has its own plans and prices: start over with the plan it suggests.
            terms.setPlanChoice("");
            terms.clearError("establishmentId");
            terms.clearError("planType");
          }}
        />
        {establishmentId !== null && <QuoteLoadStatus query={billingQuery} />}
      </FormField>

      {pendingClaim && (
        <InlineNotice tone="warning" role="alert" icon={FileClock}>
          <p>Este local tiene un comprobante pendiente de revisión: confirmalo desde Comprobantes para no duplicar el pago.</p>
          <Link
            href={paymentClaimsPath(pendingClaim.establishmentId)}
            className="mt-1 inline-block font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
          >
            Ir a Comprobantes
          </Link>
        </InlineNotice>
      )}

      <PaymentTermsFields terms={terms} idPrefix="register-payment" establishmentId={establishmentId} billing={billing} disabled={isSubmitting} />

      <ReceiptFileField
        id="register-payment-receipt"
        label="Comprobante (opcional)"
        file={file}
        error={fileError}
        disabled={isSubmitting}
        onSelect={(picked, problem) => {
          setFile(picked);
          setFileError(problem);
        }}
      />

      {submitError && (
        <InlineNotice tone="warning" role="alert">
          {submitError}
        </InlineNotice>
      )}
    </FormDialog>
  );
}
