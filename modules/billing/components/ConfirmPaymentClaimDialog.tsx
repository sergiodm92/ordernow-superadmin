"use client";

import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useConfirmPaymentClaim, useEstablishmentBilling } from "../hooks/useBilling";
import type { PaymentClaim } from "../types/billing";
import { dayNotAfterToday } from "../utils/billingDates";
import { isPaymentClaimClosedError, paymentClaimErrorMessage } from "../utils/billingErrors";
import { claimEstablishmentName } from "../utils/billingFormat";
import { planTypeLabel } from "../utils/billingLabels";
import { toConfirmPaymentClaimBody } from "../validations/registerPaymentValidation";
import { PaymentClaimSummary } from "./PaymentClaimSummary";
import { PaymentTermsFields, QuoteLoadStatus } from "./PaymentTermsFields";
import { PaymentClaimReceiptDialog } from "./ReceiptDialog";
import { usePaymentForm } from "./usePaymentForm";

interface ConfirmPaymentClaimDialogProps {
  /** The receipt to confirm (PENDING). Kept while the dialog fades out. */
  claim: PaymentClaim | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * "Confirmar pago": registers the payment a receipt a restaurant sent stands for. The admin decides the terms, like in
 * "Registrar pago" (same fields, quote and checks: `usePaymentForm`), for the restaurant of the receipt, which cannot be
 * changed; the receipt becomes the payment's, so there is nothing to upload. Works whatever the restaurant's state: a
 * LOCKED one is unlocked, and a pending cancellation the payment covers past is taken back (the notice says so).
 *
 * The plan and the months the restaurant asked for (when it did) are the starting values of the form; the admin can
 * change them, and nothing is confirmed until the submit. A requested plan that is not active (the LIGHT plan starts
 * inactive) cannot be picked: the dialog says so and suggests no plan, so the admin chooses on purpose.
 *
 * A refusal of the registration (a provider bills the owner, the plan has no price) leaves the receipt PENDING: the
 * dialog stays open with what was typed. One that closes the receipt (someone reviewed it, the restaurant withdrew
 * it) stops offering the confirm.
 */
export function ConfirmPaymentClaimDialog({ claim, open, onOpenChange }: ConfirmPaymentClaimDialogProps) {
  const establishmentId = claim?.establishmentId ?? null;
  const billingQuery = useEstablishmentBilling(establishmentId, open);
  const billing = billingQuery.data;
  // The money arrived at the latest when the restaurant sent the receipt: that day, not the day it is reviewed. The plan
  // and the months it asked for start in the form, but the admin decides: nothing is confirmed by what was asked.
  const terms = usePaymentForm(establishmentId, billing, {
    defaultPaidAt: dayNotAfterToday(claim?.submittedAt, new Date()),
    requestedPlanType: claim?.requestedPlanType,
    requestedMonths: claim?.requestedMonths,
  });
  const confirm = useConfirmPaymentClaim();

  const [submitError, setSubmitError] = useState<string | null>(null);
  // The receipt is no longer PENDING (or no longer exists): confirming again cannot work.
  const [claimClosed, setClaimClosed] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  // A second submit before the first one re-renders would send it twice: the ref sees it, a state would not yet.
  const submitting = useRef(false);

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      terms.reset();
      setSubmitError(null);
      setClaimClosed(false);
      setReceiptOpen(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!claim || submitting.current || claimClosed) return;
    if (!terms.validate()) return;

    submitting.current = true;
    setSubmitError(null);
    try {
      await confirm.mutateAsync({ claimId: claim.id, body: toConfirmPaymentClaimBody(terms.form, terms.now) });
    } catch (error) {
      // A refusal the panel words is shown here; any other was already toasted by the interceptor. Nothing was saved.
      setSubmitError(paymentClaimErrorMessage(error) ?? null);
      if (isPaymentClaimClosedError(error)) setClaimClosed(true);
      return;
    } finally {
      submitting.current = false;
    }
    toast.success(`Pago confirmado: ${claimEstablishmentName(claim)} quedó cubierto y su dueño recibe un email con el detalle.`);
    handleOpenChange(false);
  };

  const submitDisabled = !claim || claimClosed || terms.planWithoutPrice || terms.planMissing || billingQuery.isPending;

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Confirmar pago"
      description="Registra el pago de la transferencia que avisó el restaurante. El comprobante que mandó queda como comprobante del pago."
      onSubmit={handleSubmit}
      submitLabel="Confirmar pago"
      isSubmitting={confirm.isPending}
      submitDisabled={submitDisabled}
      noValidate
      className="sm:max-w-xl"
    >
      <InlineNotice tone="info" role="note">
        <p>
          Al confirmarlo, el restaurante queda cubierto por el plan y los meses que elijas (si estaba bloqueado, se desbloquea) y el dueño recibe
          un email con el detalle (monto, plan, período, referencia). Un monto mal escrito también le llega.
        </p>
        <p className="mt-1">Si el comprobante no corresponde, cierra este diálogo y recházalo: el restaurante verá el motivo.</p>
      </InlineNotice>

      {claim && (
        <PaymentClaimSummary
          claim={claim}
          entitlementState={billing?.entitlement.state}
          lastPlanType={billing?.entitlement.lastPlanType}
          onViewReceipt={() => setReceiptOpen(true)}
        />
      )}
      {establishmentId !== null && <QuoteLoadStatus query={billingQuery} />}

      {terms.requestedPlanUnavailable && claim?.requestedPlanType && (
        <InlineNotice tone="warning" role="status">
          El restaurante pidió el plan {planTypeLabel(claim.requestedPlanType)}, pero ese plan no está activo y por eso no aparece en la lista.
          Actívalo en Planes (revisa antes sus límites y precios) o confirma con otro plan.
        </InlineNotice>
      )}

      <PaymentTermsFields
        terms={terms}
        idPrefix="confirm-claim"
        establishmentId={establishmentId}
        billing={billing}
        disabled={confirm.isPending || claimClosed}
        paidAtHint="Empieza en el día en que el restaurante mandó el comprobante. Cámbialo si el dinero llegó otro día."
      />

      {submitError && (
        <InlineNotice tone="warning" role="alert">
          {submitError}
        </InlineNotice>
      )}

      {/* Inside the dialog's tree, so Radix stacks it over this one (Escape or a click outside closes only the receipt). */}
      <PaymentClaimReceiptDialog claim={claim} open={receiptOpen} onOpenChange={setReceiptOpen} />
    </FormDialog>
  );
}
