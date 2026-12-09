import type { ReactNode } from "react";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { StatusPill, type StatusPillTone } from "@/components/common/StatusPill";
import { cn } from "@/lib/utils";
import type { SubscriptionSummary } from "../../types/subscription";
import type { AdminUser } from "../../types/user";
import { accountStatus, type AccountStatusSource } from "../../utils/accountStatus";
import { formatDate } from "../../utils/establishmentDetail";
import { isAssignedPlanInForce, isAssignedPlanLapsed, providerLabel, statusLabel } from "../../utils/subscriptionLabels";

// The cells of a user row, shared by the flat list and the list grouped by establishment: the two views
// show an account the same way, so they cannot drift apart.

/** What a row of either view can do with its account. The page owns the dialogs these open. */
export interface UserRowHandlers {
  onEdit: (user: AdminUser) => void;
  /** `ownedEstablishments`: how many the account owns (the backend refuses to delete an owner until they are gone). */
  onDelete: (user: AdminUser, ownedEstablishments: number) => void;
  onChangeRole: (user: AdminUser) => void;
}

/** The empty value of a cell. */
export const NoValue = () => <span className="text-zinc-500 dark:text-zinc-400">—</span>;

interface UserIdentityProps {
  user: Pick<AdminUser, "id" | "firstName" | "lastName" | "email">;
  /** Badges next to the name (the "Dueño" tag of an establishment's owner). */
  badges?: ReactNode;
  /** The tooltip of the cell; the full id by default (it used to be a column of its own, which pushed the actions off screen). */
  title?: string;
  className?: string;
}

/** Name and email of an account. */
export function UserIdentity({ user, badges, title, className }: UserIdentityProps) {
  return (
    <div title={title ?? `ID: ${user.id}`} className={className}>
      {/* The badges flow inline after the name and drop under it when they do not fit. */}
      <p className="font-medium text-zinc-900 dark:text-white">
        {user.firstName} {user.lastName}
        {badges}
      </p>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        <BreakableEmail email={user.email} />
      </p>
    </div>
  );
}

/** The state of the account as a pill. */
export function AccountStatusPill({ user }: { user: AccountStatusSource }) {
  const { tone, label } = accountStatus(user);
  return <StatusPill tone={tone}>{label}</StatusPill>;
}

interface PlanCellProps {
  subscription: SubscriptionSummary;
  className?: string;
}

/**
 * The plan of an owner: its name, and under it who bills it (or why it is not in good standing). A plan assigned to the
 * owner by hand says until when it covers (the date the backend sends), or that it ended: a lapsed row still reads ACTIVE.
 */
export function PlanCell({ subscription, className }: PlanCellProps) {
  const lapsed = isAssignedPlanLapsed(subscription);
  const coveredUntil = formatDate(subscription.assignedPlanCoveredUntil);
  const detail = lapsed
    ? `Terminó el ${coveredUntil}`
    : isAssignedPlanInForce(subscription)
      ? subscription.status === "ACTIVE"
        ? `Asignado hasta el ${coveredUntil}`
        : `${statusLabel(subscription.status)} · hasta el ${coveredUntil}`
      : subscription.status !== "ACTIVE"
        ? statusLabel(subscription.status)
        : subscription.paymentProvider
          ? providerLabel(subscription.paymentProvider)
          : subscription.plan.planType !== "FREE"
            ? "Sin cobro"
            : null;
  const tone: StatusPillTone = lapsed
    ? "neutral"
    : subscription.status !== "ACTIVE"
      ? "warning"
      : subscription.plan.planType === "FREE"
        ? "neutral"
        : "info";

  return (
    <div className={cn("flex flex-col items-start gap-1", className)}>
      <StatusPill tone={tone}>{subscription.plan.displayName}</StatusPill>
      {detail && <span className="text-xs text-zinc-500 dark:text-zinc-400">{detail}</span>}
    </div>
  );
}
