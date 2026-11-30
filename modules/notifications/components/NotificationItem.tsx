"use client";

import {
  Bell,
  Bike,
  Clock,
  HandCoins,
  Lock,
  LockOpen,
  Megaphone,
  PackageMinus,
  PackageX,
  Scale,
  Store,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Notification } from "../types/notification";
import { timeAgo } from "../utils/timeAgo";

interface NotificationItemProps {
  notification: Notification;
  onMarkAsRead: (id: string) => void;
}

/** Notifications of the system (`kind` set) get the icon of what they tell about. */
const KIND_ICONS: Record<string, LucideIcon> = {
  CASH_DIFFERENCE: Scale,
  CASH_OPEN_OVERDUE: Clock,
  CASH_WHILE_CLOSED: Lock,
  CASH_OPENING_DIFFERENCE: LockOpen,
  COURIER_SETTLEMENT_REQUESTED: HandCoins,
  COURIER_SETTLEMENT_DIFFERENCE: Scale,
  WAITER_TABLES_CHANGED: Users,
  DELIVERY_ASSIGNED: Bike,
  INGREDIENT_OUT: PackageX,
  INGREDIENT_LOW: PackageMinus,
};

const iconOf = ({ kind, type }: Notification): LucideIcon => {
  if (kind) return KIND_ICONS[kind] ?? Bell;
  return type === "ESTABLISHMENT" ? Store : Megaphone;
};

const senderOf = ({ senderName, kind }: Notification): string | null => senderName || (kind ? "Sistema" : null);

/** One notification: unread tint and dot, icon chip, title, time, body and who sent it. */
export function NotificationItem({ notification, onMarkAsRead }: NotificationItemProps) {
  const Icon = iconOf(notification);
  const meta = [senderOf(notification), notification.establishmentName].filter(Boolean).join(" · ");
  const { isRead } = notification;

  const markAsRead = () => {
    if (!isRead) onMarkAsRead(notification.id);
  };

  return (
    // Clicking the row is a mouse shortcut; the keyboard has the "Marcar como leída" button below.
    <li
      onClick={markAsRead}
      className={cn(
        "border-b border-zinc-200/60 px-4 py-3 transition-colors duration-200 last:border-b-0 dark:border-white/[0.06]",
        isRead
          ? "hover:bg-zinc-50 dark:hover:bg-white/5"
          : "cursor-pointer bg-brand-secondary-subtle/50 hover:bg-brand-secondary-subtle dark:bg-brand-secondary/10 dark:hover:bg-brand-secondary/15"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="mt-2 h-2 w-2 shrink-0">
          {!isRead && (
            <>
              <div className="h-2 w-2 rounded-full bg-brand-secondary" aria-hidden="true" />
              <span className="sr-only">Sin leer</span>
            </>
          )}
        </div>
        <span
          className="mt-0.5 shrink-0 rounded-full bg-zinc-100 p-1.5 text-zinc-600 dark:bg-white/10 dark:text-zinc-300"
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{notification.title}</p>
            <time
              dateTime={notification.createdAt}
              className="whitespace-nowrap text-xs text-zinc-500 dark:text-zinc-400"
            >
              {timeAgo(notification.createdAt)}
            </time>
          </div>
          <p className="mt-0.5 line-clamp-3 text-sm text-zinc-600 dark:text-zinc-300">{notification.body}</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            {meta ? <span className="text-xs text-zinc-500 dark:text-zinc-400">{meta}</span> : <span />}
            {!isRead && (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs text-brand-dark dark:text-brand-lighter"
                aria-label={`Marcar como leída: ${notification.title}`}
                onClick={(event) => {
                  // The row would mark it as read a second time
                  event.stopPropagation();
                  markAsRead();
                }}
              >
                Marcar como leída
              </Button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}
