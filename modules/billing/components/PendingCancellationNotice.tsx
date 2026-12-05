"use client";

import { CalendarX2 } from "lucide-react";
import { InlineNotice } from "@/components/common/InlineNotice";
import { formatDate } from "../utils/billingFormat";

/** A restaurant whose subscription is cancelled and has not ended: its name (when there are several) and the day it ends. */
export interface PendingCancellationOfRestaurant {
  establishmentId: number;
  name?: string;
  endsAt: string;
}

interface PendingCancellationNoticeProps {
  cancellations: readonly PendingCancellationOfRestaurant[];
}

/**
 * Said in the dialogs that register a payment or give a bonification: what is registered for a restaurant whose
 * cancellation is pending and covers it past the day it ends takes the cancellation back (the backend revokes it in the
 * same transaction). The day is the exclusive end, the day it locks, printed like every other date of the billing.
 * Nothing is drawn when no chosen restaurant has one.
 */
export function PendingCancellationNotice({ cancellations }: PendingCancellationNoticeProps) {
  if (cancellations.length === 0) return null;
  const [only] = cancellations;
  return (
    <InlineNotice tone="warning" role="note" icon={CalendarX2}>
      {cancellations.length === 1 && !only.name ? (
        <p>
          Este local tiene una suscripción cancelada que termina el {formatDate(only.endsAt)}. Si registrás un pago o una bonificación que cubra
          después de esa fecha, la cancelación se anula.
        </p>
      ) : (
        <>
          <ul className="list-disc pl-4">
            {cancellations.map((cancellation) => (
              <li key={cancellation.establishmentId}>
                {cancellation.name ?? `Restaurante ${cancellation.establishmentId}`} tiene una suscripción cancelada que termina el{" "}
                {formatDate(cancellation.endsAt)}.
              </li>
            ))}
          </ul>
          <p className="mt-1">Si registrás un pago o una bonificación que cubra después de esa fecha, la cancelación se anula.</p>
        </>
      )}
    </InlineNotice>
  );
}
