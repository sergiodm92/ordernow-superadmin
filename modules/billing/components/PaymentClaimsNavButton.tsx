"use client";

import { useSidebar } from "@/contexts/SidebarContext";
import { cn } from "@/lib/utils";
import { SidebarNavButton, type SidebarNavButtonProps } from "@/components/layouts/SidebarNavButton";
import { usePendingPaymentClaimsCount } from "../hooks/useBilling";

/** The look of the chat's unread pill: a count that asks for attention. */
const PENDING_PILL_CLASS =
  "inline-flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-none text-white";

const pendingWords = (count: number): string => `${count} ${count === 1 ? "comprobante por revisar" : "comprobantes por revisar"}`;

/**
 * The sidebar item of "Comprobantes", with the number of receipts waiting for a review. The badge disappears at 0
 * (it never reads "0"), and also when the backend cannot answer (a backend without the route: no badge, no toast).
 */
export function PaymentClaimsNavButton(props: Omit<SidebarNavButtonProps, "badge" | "badgeLabel">) {
  const { data: pending = 0 } = usePendingPaymentClaimsCount();
  const { isCollapsed } = useSidebar();

  if (pending <= 0) return <SidebarNavButton {...props} />;

  return (
    <SidebarNavButton
      {...props}
      badgeLabel={pendingWords(pending)}
      badge={
        <span className={cn(PENDING_PILL_CLASS, isCollapsed && "ring-2 ring-white dark:ring-zinc-950")}>
          {pending > 99 ? "99+" : pending}
          <span className="sr-only"> {pending === 1 ? "comprobante por revisar" : "comprobantes por revisar"}</span>
        </span>
      }
    />
  );
}
