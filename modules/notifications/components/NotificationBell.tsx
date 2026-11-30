"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useUnreadCount } from "../hooks/useNotifications";
import { NotificationList } from "./NotificationList";

interface NotificationBellProps {
  /** Where the popover opens relative to the bell: the sidebar opens it to the right, the mobile header below. */
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  className?: string;
}

/** The bell with the unread badge (asked to the backend every minute) and the inbox popover. */
export function NotificationBell({ side = "bottom", align = "end", className }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const { data: unreadCount = 0 } = useUnreadCount();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("relative", className)}
          aria-label={unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : "Notificaciones"}
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-brand-secondary px-1 text-[10px] font-bold text-zinc-900 ring-2 ring-white dark:ring-zinc-950"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side={side}
        align={align}
        sideOffset={side === "right" || side === "left" ? 12 : 8}
        collisionPadding={16}
        className="w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border-zinc-200/60 bg-white/90 p-0 shadow-lg backdrop-blur-xl dark:border-white/10 dark:bg-zinc-950/90"
      >
        <NotificationList maxHeight="400px" />
        <div className="border-t border-zinc-200/60 px-4 py-2 text-center dark:border-white/[0.06]">
          <Link
            href="/dashboard/notifications"
            onClick={() => setOpen(false)}
            className="rounded text-xs font-medium text-brand-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-brand-lighter"
          >
            Ver todas las notificaciones
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
