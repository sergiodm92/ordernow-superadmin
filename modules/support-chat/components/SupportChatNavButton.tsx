"use client";

import { useSidebar } from "@/contexts/SidebarContext";
import { cn } from "@/lib/utils";
import { SidebarNavButton, type SidebarNavButtonProps } from "@/components/layouts/SidebarNavButton";
import { useAdminUnread } from "../hooks/useSupportQueries";
import { UNREAD_PILL_CLASS } from "./InboxRow";

/**
 * The sidebar item of the chat, with the number of CONVERSATIONS that have unread messages. The badge
 * disappears at 0 (it never reads "0"); folded, it floats over the icon.
 */
export function SupportChatNavButton(props: Omit<SidebarNavButtonProps, "badge" | "badgeLabel">) {
  const { data: conversations = 0 } = useAdminUnread();
  const { isCollapsed } = useSidebar();

  if (conversations <= 0) return <SidebarNavButton {...props} />;

  const words = `${conversations} ${conversations === 1 ? "conversación sin leer" : "conversaciones sin leer"}`;
  return (
    <SidebarNavButton
      {...props}
      badgeLabel={words}
      badge={
        <span className={cn(UNREAD_PILL_CLASS, isCollapsed && "ring-2 ring-white dark:ring-zinc-950")}>
          {conversations > 99 ? "99+" : conversations}
          <span className="sr-only"> {conversations === 1 ? "conversación sin leer" : "conversaciones sin leer"}</span>
        </span>
      }
    />
  );
}
