"use client";

import { useState } from "react";
import { BadgeMinus } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { RowActionButton } from "@/components/common/DataTable";
import { InlineNotice } from "@/components/common/InlineNotice";
import { Button } from "@/components/ui/button";
import { planAssignmentErrorMessage } from "@/modules/billing/utils/billingErrors";
import { useRemoveAssignedPlan } from "../../hooks/useUserSubscriptions";
import type { SubscriptionSummary } from "../../types/subscription";
import { formatDate } from "../../utils/establishmentDetail";
import { isAssignedPlanInForce } from "../../utils/subscriptionLabels";

interface RemoveAssignedPlanDialogProps {
  userId: string;
  /** The owner's name, as the dialog and the toast say it. */
  name: string;
  /** The stored subscription of the owner. Nothing is drawn unless it is a plan assigned by hand that is still in force (see `isAssignedPlanInForce`). */
  subscription?: SubscriptionSummary;
  /** `icon`: the icon button of a table row. `button`: a labelled button, for a card. */
  variant?: "icon" | "button";
}

/**
 * "Quitar plan asignado": takes back the plan that was assigned to an OWNER by hand, which covers every establishment of
 * theirs until `assignedPlanCoveredUntil`. A plan belongs to one establishment now, so this is the only thing left to do
 * with an owner's plan: giving one is done per establishment (Bonificaciones, or its Suscripción tab). It draws nothing
 * unless that plan is still in force: not for FREE, not for one that Stripe or Mercado Pago bill (the backend would refuse
 * with a 409) and not for one that already lapsed (it covers nothing, so there is nothing to take back). The callers do
 * not have to repeat that rule.
 */
export function RemoveAssignedPlanDialog({ userId, name, subscription, variant = "icon" }: RemoveAssignedPlanDialogProps) {
  const [open, setOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const removePlan = useRemoveAssignedPlan();

  if (!subscription || !isAssignedPlanInForce(subscription)) return null;

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setSubmitError(null);
  };

  const handleConfirm = async () => {
    setSubmitError(null);
    try {
      await removePlan.mutateAsync(userId);
    } catch (error) {
      // The refusal the panel words (a paid plan is never sent, so it is a safety net) shows here; any other one
      // (the provider that still bills the owner, no network) was already toasted by the axios interceptor.
      setSubmitError(planAssignmentErrorMessage(error) ?? null);
      return;
    }
    toast.success(`Se quitó el plan asignado a ${name}`);
    handleOpenChange(false);
  };

  const label = variant === "icon" ? `Quitar el plan asignado a ${name}` : "Quitar plan asignado";

  return (
    <>
      {variant === "icon" ? (
        <RowActionButton label={label} icon={BadgeMinus} onClick={() => setOpen(true)} />
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          <BadgeMinus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {label}
        </Button>
      )}
      <ConfirmDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="Quitar plan asignado"
        description={`Se quita el plan ${subscription.plan.displayName} que se le asignó a ${name}. Ese plan cubre a todos sus establecimientos hasta el ${formatDate(subscription.assignedPlanCoveredUntil)}.`}
        confirmLabel="Quitar plan"
        destructive
        isLoading={removePlan.isPending}
        onConfirm={handleConfirm}
      >
        <div className="space-y-3 text-sm text-zinc-600 dark:text-zinc-400">
          <p>
            Cada establecimiento conserva solo lo que tiene por sí mismo (sus meses gratis o sus pagos). El que no tenga ninguno
            queda sin plan: bloqueado o, si el servidor tiene activado el plan Free, en ese plan.
          </p>
          <p>Para darle un plan a un solo establecimiento, usa Bonificaciones o la pestaña Suscripción de ese establecimiento.</p>
          {submitError && (
            <InlineNotice tone="warning" role="alert">
              {submitError}
            </InlineNotice>
          )}
        </div>
      </ConfirmDialog>
    </>
  );
}
