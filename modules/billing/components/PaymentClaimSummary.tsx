"use client";

import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KeyValueList } from "@/modules/admin/components/establishments/detail/DetailCard";
import type { EntitlementState, PaymentClaim } from "../types/billing";
import { claimEstablishmentName, formatDateTime, personLabel } from "../utils/billingFormat";
import { claimRequestLabel, planTypeLabel } from "../utils/billingLabels";
import { formatFileSize } from "../utils/receiptFile";
import { EntitlementPill } from "./BillingPills";

interface PaymentClaimSummaryProps {
  claim: PaymentClaim;
  /** Opens the receipt (a dialog over this one). */
  onViewReceipt: () => void;
  /** Where the restaurant stands now, once its billing loaded (a LOCKED one is unlocked by confirming). */
  entitlementState?: EntitlementState;
  /** A LOCKED restaurant: the plan of its last coverage, the one its owner's lock screen quoted for the transfer. */
  lastPlanType?: string | null;
}

/**
 * What a restaurant sent, at the top of the confirm and reject dialogs: who, when, the plan and months it says the receipt
 * pays for, its note and its receipt. The note is the restaurant's own text (often the bank, the months, the plan it means
 * to pay), so it is shown as written.
 */
export function PaymentClaimSummary({ claim, onViewReceipt, entitlementState, lastPlanType }: PaymentClaimSummaryProps) {
  const owner = personLabel(claim.ownerName, claim.ownerEmail);
  const sender = personLabel(claim.submittedByName, claim.submittedByEmail);
  // The owner sends it most of the time; an employee with an admin role can too, and then it is worth saying.
  const sentBySomeoneElse = sender !== null && claim.submittedByEmail !== claim.ownerEmail;
  // What the owner picked when sending the receipt (null on a receipt sent without saying).
  const requested = claimRequestLabel(claim);

  return (
    <div className="rounded-lg border border-zinc-200 p-3 dark:border-white/10">
      <KeyValueList
        items={[
          { label: "Restaurante", value: claimEstablishmentName(claim) },
          ...(entitlementState ? [{ label: "Suscripción", value: <EntitlementPill state={entitlementState} /> }] : []),
          { label: "Dueño", value: owner },
          {
            label: "Enviado",
            value: sentBySomeoneElse ? `${formatDateTime(claim.submittedAt)}, por ${sender}` : formatDateTime(claim.submittedAt),
          },
          {
            label: "Plan que pidió",
            value: requested ?? <span className="text-zinc-500 dark:text-zinc-400">No indicó qué plan paga.</span>,
          },
          {
            label: "Nota del restaurante",
            value: claim.note?.trim() ? claim.note : <span className="text-zinc-500 dark:text-zinc-400">No dejó ninguna nota.</span>,
            multiline: true,
          },
          ...(lastPlanType ? [{ label: "Último plan del local", value: planTypeLabel(lastPlanType) }] : []),
          {
            label: "Comprobante",
            value: (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  {claim.receipt.fileName} ({formatFileSize(claim.receipt.sizeBytes)})
                </span>
                <Button type="button" variant="outline" size="sm" className="h-7 px-2" onClick={onViewReceipt}>
                  <FileText className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Ver comprobante
                </Button>
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
