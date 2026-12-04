"use client";

import type { ReactNode } from "react";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import type { SubscriptionGrant } from "../types/billing";
import { formatDay, formatPeriod } from "../utils/billingFormat";
import { grantTypeLabel, planTypeLabel } from "../utils/billingLabels";
import { GrantStatePill } from "./BillingPills";

const EMPTY = <span className="text-zinc-500 dark:text-zinc-400">—</span>;

/** Only a grant that is running or coming can be taken back: an ended one has nothing left and a revoked one is final. */
export const canRevokeGrant = (grant: Pick<SubscriptionGrant, "state">): boolean => grant.state === "ACTIVE" || grant.state === "SCHEDULED";

/** "Plan Pro" for free months, "30 %" for a discount. */
const planOrPercent = (grant: SubscriptionGrant): ReactNode => {
  if (grant.type === "FREE_PERIOD") return grant.planType ? planTypeLabel(grant.planType) : EMPTY;
  return grant.percent != null ? `${grant.percent} %` : EMPTY;
};

const columns: DataTableColumn<SubscriptionGrant>[] = [
  {
    key: "establishment",
    label: "Restaurante",
    render: (grant) => (
      <div>
        <p className="font-medium text-zinc-900 dark:text-white">{grant.establishmentName}</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          <BreakableEmail email={grant.ownerEmail} />
        </p>
      </div>
    ),
  },
  { key: "type", label: "Tipo", className: "whitespace-nowrap", render: (grant) => grantTypeLabel(grant.type) },
  { key: "benefit", label: "Plan o descuento", className: "whitespace-nowrap", render: planOrPercent },
  { key: "period", label: "Período", className: "whitespace-nowrap", render: (grant) => formatPeriod(grant.startsAt, grant.endsAt) },
  { key: "state", label: "Estado", render: (grant) => <GrantStatePill state={grant.state} /> },
  {
    key: "reason",
    label: "Motivo",
    className: "min-w-[180px] max-w-[280px]",
    render: (grant) => (
      <span title={grant.reason} className="line-clamp-2 [overflow-wrap:anywhere]">
        {grant.reason}
      </span>
    ),
  },
  {
    key: "grantedBy",
    label: "Otorgada por",
    // null when that super admin's account was deleted since.
    render: (grant) => (grant.grantedByEmail ? <BreakableEmail email={grant.grantedByEmail} /> : EMPTY),
  },
  {
    key: "revoked",
    label: "Revocación",
    className: "min-w-[180px] max-w-[280px]",
    render: (grant) =>
      grant.revokedAt ? (
        <div className="[overflow-wrap:anywhere]">
          <p>
            {formatDay(grant.revokedAt)}
            {grant.revokedByEmail ? ` · ${grant.revokedByEmail}` : ""}
          </p>
          {grant.revokeReason && (
            <p title={grant.revokeReason} className="line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
              {grant.revokeReason}
            </p>
          )}
        </div>
      ) : (
        EMPTY
      ),
  },
];

interface GrantsTableProps {
  grants: SubscriptionGrant[];
  isLoading?: boolean;
  emptyState: ReactNode;
  /** The buttons of a row. */
  actions?: (grant: SubscriptionGrant) => ReactNode;
}

/** The grants as a table: whom, what, for how long, in which state and, when taken back, by whom and why. */
export const GrantsTable = ({ grants, isLoading, emptyState, actions }: GrantsTableProps) => (
  <DataTable data={grants} columns={columns} rowKey={(grant) => grant.id} isLoading={isLoading} emptyState={emptyState} actions={actions} />
);
