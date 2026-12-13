"use client";

import { useSidebar } from "@/contexts/SidebarContext";
import { cn } from "@/lib/utils";
import { SidebarNavButton, type SidebarNavButtonProps } from "@/components/layouts/SidebarNavButton";
import { useNewContactMessagesCount } from "../hooks/useContactMessages";
import { newMessagesWords } from "../utils/contactMessageLabels";

/** The look of the chat's unread pill: a count that asks for attention. */
const NEW_PILL_CLASS =
  "inline-flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-none text-white";

/**
 * The sidebar item of "Mensajes de contacto", with the number of messages nobody read yet. The badge disappears at 0
 * (it never reads "0"), and also when the backend cannot answer (a backend without the route: no badge, no toast).
 */
export function ContactMessagesNavButton(props: Omit<SidebarNavButtonProps, "badge" | "badgeLabel">) {
  const { data: count = 0 } = useNewContactMessagesCount();
  const { isCollapsed } = useSidebar();

  if (count <= 0) return <SidebarNavButton {...props} />;

  return (
    <SidebarNavButton
      {...props}
      badgeLabel={newMessagesWords(count)}
      badge={
        <span className={cn(NEW_PILL_CLASS, isCollapsed && "ring-2 ring-white dark:ring-zinc-950")}>
          {count > 99 ? "99+" : count}
          <span className="sr-only"> {count === 1 ? "mensaje nuevo" : "mensajes nuevos"}</span>
        </span>
      }
    />
  );
}
