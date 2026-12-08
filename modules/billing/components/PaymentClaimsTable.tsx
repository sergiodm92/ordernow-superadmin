"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { StatusPill } from "@/components/common/StatusPill";
import { establishmentDetailPath } from "@/modules/admin/utils/establishmentDetail";
import type { PaymentClaim } from "../types/billing";
import { claimEstablishmentName, formatDateTime, formatDay, personLabel } from "../utils/billingFormat";
import { paymentClaimStatusLabel, paymentClaimStatusTone, planTypeLabel, requestedMonthsLabel } from "../utils/billingLabels";

const EMPTY = <span className="text-zinc-500 dark:text-zinc-400">—</span>;
const MUTED = "text-xs text-zinc-500 dark:text-zinc-400";

/** The subscription tab of a restaurant: where its billing is, with the shortcuts to register a payment. */
export const establishmentSubscriptionPath = (establishmentId: number): string => `${establishmentDetailPath(establishmentId)}?tab=suscripcion`;

const Owner = ({ claim }: { claim: PaymentClaim }) => {
  const sender = personLabel(claim.submittedByName, claim.submittedByEmail);
  const sentBySomeoneElse = sender !== null && claim.submittedByEmail !== claim.ownerEmail;
  if (!claim.ownerName && !claim.ownerEmail && !sentBySomeoneElse) return EMPTY;
  return (
    <div className="space-y-0.5">
      {claim.ownerName && <p className="font-medium text-zinc-900 dark:text-white">{claim.ownerName}</p>}
      {claim.ownerEmail && (
        <p className={claim.ownerName ? MUTED : undefined}>
          <BreakableEmail email={claim.ownerEmail} />
        </p>
      )}
      {sentBySomeoneElse && <p className={`${MUTED} [overflow-wrap:anywhere]`}>Lo mandó {sender}</p>}
    </div>
  );
};

/** The plan and the months the restaurant says the receipt pays for; a dash for a receipt sent without saying. */
const Requested = ({ claim }: { claim: PaymentClaim }) => {
  if (!claim.requestedPlanType && !claim.requestedMonths) return EMPTY;
  return (
    <div className="space-y-0.5">
      {claim.requestedPlanType && <p className="font-medium text-zinc-900 dark:text-white">{planTypeLabel(claim.requestedPlanType)}</p>}
      {claim.requestedMonths && <p className={MUTED}>{requestedMonthsLabel(claim.requestedMonths)}</p>}
    </div>
  );
};

/** The status, and once reviewed who and when (and the reason of a rejection, as the restaurant reads it). */
const Review = ({ claim }: { claim: PaymentClaim }) => (
  <div className="space-y-1">
    <StatusPill tone={paymentClaimStatusTone(claim.status)}>{paymentClaimStatusLabel(claim.status)}</StatusPill>
    {claim.status !== "PENDING" && claim.reviewedAt && (
      <p className={`${MUTED} [overflow-wrap:anywhere]`}>
        {formatDay(claim.reviewedAt)}
        {claim.reviewedByEmail ? ` · ${claim.reviewedByEmail}` : ""}
      </p>
    )}
    {claim.status === "REJECTED" && claim.rejectReason && (
      <p className="line-clamp-2 max-w-[16rem] text-xs text-zinc-600 [overflow-wrap:anywhere] dark:text-zinc-400" title={claim.rejectReason}>
        Motivo: {claim.rejectReason}
      </p>
    )}
  </div>
);

const COLUMNS: DataTableColumn<PaymentClaim>[] = [
  {
    key: "establishment",
    label: "Restaurante",
    render: (claim) => (
      <Link
        href={establishmentSubscriptionPath(claim.establishmentId)}
        className="rounded-sm font-medium text-zinc-900 hover:text-brand-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:text-white dark:hover:text-brand-lighter"
      >
        {claimEstablishmentName(claim)}
      </Link>
    ),
  },
  { key: "owner", label: "Dueño", render: (claim) => <Owner claim={claim} /> },
  { key: "submittedAt", label: "Enviado el", className: "whitespace-nowrap", render: (claim) => formatDateTime(claim.submittedAt) },
  { key: "requested", label: "Plan pedido", render: (claim) => <Requested claim={claim} /> },
  {
    key: "note",
    label: "Nota",
    render: (claim) =>
      claim.note?.trim() ? (
        <p className="line-clamp-2 max-w-[18rem] [overflow-wrap:anywhere]" title={claim.note}>
          {claim.note}
        </p>
      ) : (
        EMPTY
      ),
  },
  { key: "status", label: "Estado", render: (claim) => <Review claim={claim} /> },
];

interface PaymentClaimsTableProps {
  claims: PaymentClaim[];
  isLoading?: boolean;
  emptyState: ReactNode;
  /** The buttons of a row (see `usePaymentClaimActions`). */
  actions: (claim: PaymentClaim) => ReactNode;
}

/**
 * The receipts the restaurants sent, in the order the server gives them (the PENDING queue oldest first, the
 * grace of the oldest runs out first; the reviewed ones newest first): the list is never sorted here.
 */
export const PaymentClaimsTable = ({ claims, isLoading, emptyState, actions }: PaymentClaimsTableProps) => (
  <DataTable data={claims} columns={COLUMNS} rowKey={(claim) => claim.id} isLoading={isLoading} emptyState={emptyState} actions={actions} />
);
