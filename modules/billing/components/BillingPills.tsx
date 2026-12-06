import { FileCheck2, FileX2 } from "lucide-react";
import { BrandChip } from "@/components/common/BrandChip";
import { StatusPill } from "@/components/common/StatusPill";
import type { PaymentReceipt } from "../types/billing";
import {
  discountSourceLabel,
  entitlementStateLabel,
  entitlementStateTone,
  grantStateLabel,
  grantStateTone,
  paymentStatusLabel,
  paymentStatusTone,
} from "../utils/billingLabels";
import { standingLabel, standingTone, type SubscriberStanding } from "../utils/subscribers";

export const PaymentStatusPill = ({ status }: { status: string }) => (
  <StatusPill tone={paymentStatusTone(status)}>{paymentStatusLabel(status)}</StatusPill>
);

export const GrantStatePill = ({ state }: { state: string }) => <StatusPill tone={grantStateTone(state)}>{grantStateLabel(state)}</StatusPill>;

export const EntitlementPill = ({ state }: { state: string }) => (
  <StatusPill tone={entitlementStateTone(state)}>{entitlementStateLabel(state)}</StatusPill>
);

/** "-30 % · Bonificación": the discount a payment was charged with, and where it came from. */
export const DiscountChip = ({ percent, source }: { percent: number | null; source: string | null }) => {
  if (percent == null) return <span className="text-zinc-500 dark:text-zinc-400">—</span>;
  return (
    <BrandChip title="Descuento sobre el precio de lista, guardado con el pago">
      -{percent} %{source ? ` · ${discountSourceLabel(source)}` : ""}
    </BrandChip>
  );
};

/** Whether a payment has a receipt: an icon AND text, so the meaning does not depend on color. */
export const ReceiptIndicator = ({ receipt }: { receipt: PaymentReceipt | null }) =>
  receipt ? (
    <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400">
      <FileCheck2 className="h-4 w-4" aria-hidden="true" />
      Sí
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
      <FileX2 className="h-4 w-4" aria-hidden="true" />
      No
    </span>
  );

/** Where a restaurant stands as far as paying goes: "Al día", "Pago vencido", "Dado de baja"... */
export const SubscriberStandingPill = ({ standing }: { standing: SubscriberStanding }) => (
  <StatusPill tone={standingTone(standing)}>{standingLabel(standing)}</StatusPill>
);
