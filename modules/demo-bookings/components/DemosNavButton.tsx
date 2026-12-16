"use client";

import { useSidebar } from "@/contexts/SidebarContext";
import { cn } from "@/lib/utils";
import { SidebarNavButton, type SidebarNavButtonProps } from "@/components/layouts/SidebarNavButton";
import { useUpcomingDemoBookingsCount } from "../hooks/useDemoBookings";
import { upcomingDemosWords } from "../utils/demoBookingLabels";

/** The look of the chat's unread pill: a count that asks for attention. */
const UPCOMING_PILL_CLASS =
  "inline-flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-none text-white";

/**
 * The sidebar item of "Demos", with the number of demos still to give. The badge disappears at 0 (it never reads "0"), and also
 * when the backend cannot answer (a backend without the route: no badge, no toast).
 */
export function DemosNavButton(props: Omit<SidebarNavButtonProps, "badge" | "badgeLabel">) {
  const { data: count = 0 } = useUpcomingDemoBookingsCount();
  const { isCollapsed } = useSidebar();

  if (count <= 0) return <SidebarNavButton {...props} />;

  return (
    <SidebarNavButton
      {...props}
      badgeLabel={upcomingDemosWords(count)}
      badge={
        <span className={cn(UPCOMING_PILL_CLASS, isCollapsed && "ring-2 ring-white dark:ring-zinc-950")}>
          {count > 99 ? "99+" : count}
          <span className="sr-only"> {count === 1 ? "demo por dar" : "demos por dar"}</span>
        </span>
      }
    />
  );
}
