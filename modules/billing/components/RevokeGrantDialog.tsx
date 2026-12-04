"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useRevokeGrant } from "../hooks/useBilling";
import type { SubscriptionGrant } from "../types/billing";
import { billingErrorMessage } from "../utils/billingErrors";
import { formatPeriod } from "../utils/billingFormat";
import { grantBenefitLabel } from "../utils/billingLabels";
import { validateReason } from "../validations/grantValidation";
import { ReasonField } from "./ReasonField";

interface RevokeGrantDialogProps {
  /** The grant to revoke. Kept while the dialog fades out. */
  grant: SubscriptionGrant | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Takes a grant back from now on. It needs a reason, and it cannot be undone or edited. */
export function RevokeGrantDialog({ grant, open, onOpenChange }: RevokeGrantDialogProps) {
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const revoke = useRevokeGrant();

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
    if (!grant) return;
    const problem = validateReason(reason);
    setReasonError(problem);
    if (problem) return;

    setSubmitError(null);
    try {
      await revoke.mutateAsync({ grantId: grant.id, reason: reason.trim() });
    } catch (error) {
      setSubmitError(billingErrorMessage(error) ?? null);
      return;
    }
    toast.success("Bonificación revocada");
    handleOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Revocar la bonificación"
      description={
        grant ? `${grantBenefitLabel(grant)} para ${grant.establishmentName} · ${formatPeriod(grant.startsAt, grant.endsAt)}` : undefined
      }
      onSubmit={handleSubmit}
      submitLabel="Revocar"
      isSubmitting={revoke.isPending}
      noValidate
    >
      <InlineNotice tone="warning" icon={AlertTriangle} role="note">
        La bonificación deja de valer desde ahora, y la revocación no se puede deshacer. Una bonificación no se edita: si hay que cambiarla,
        revócala y crea otra.
      </InlineNotice>
      <ReasonField
        id="revoke-grant-reason"
        label="Motivo de la revocación"
        value={reason}
        onChange={(value) => {
          setReason(value);
          setReasonError(undefined);
        }}
        error={reasonError}
        disabled={revoke.isPending}
        placeholder="Ej.: Se otorgó al local equivocado"
        hint="Queda guardado junto con quién la revocó y cuándo. Los administradores del restaurante no ven este motivo."
      />
      {submitError && (
        <InlineNotice tone="warning" role="alert">
          {submitError}
        </InlineNotice>
      )}
    </FormDialog>
  );
}
