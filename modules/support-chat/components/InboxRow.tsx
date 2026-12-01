"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import type { SupportInboxItem } from "../types/supportChat";
import { inboxTimeLabel } from "../utils/dates";
import { inboxPreview } from "../utils/preview";
import { RestaurantAvatar } from "./RestaurantAvatar";

interface InboxRowProps {
  item: SupportInboxItem;
  selected: boolean;
  now?: Date;
}

/** The red pill with a count of unread messages (inbox rows and the sidebar badge share its look). */
export const UNREAD_PILL_CLASS =
  "inline-flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-none text-white";

/** One restaurant of the inbox: a real link, so it opens with the keyboard and in a new tab. */
export function InboxRow({ item, selected, now }: InboxRowProps) {
  const { establishment, presence, unread } = item;
  const hasUnread = unread > 0;
  const time = inboxTimeLabel(item.lastMessageAt ?? item.lastMessage?.createdAt ?? null, now);

  return (
    <li>
      <Link
        href={`/dashboard/chat?restaurante=${establishment.id}`}
        scroll={false}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "flex items-center gap-3 border-b border-zinc-200/60 px-4 py-3 transition-colors dark:border-white/[0.06]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          selected ? "bg-brand-subtle dark:bg-brand/10" : "hover:bg-zinc-50 dark:hover:bg-white/[0.04]"
        )}
      >
        <RestaurantAvatar name={establishment.name} logoUrl={establishment.logoUrl} online={presence.online} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "truncate text-sm text-zinc-900 dark:text-white",
                hasUnread ? "font-semibold" : "font-medium"
              )}
            >
              {establishment.name}
              {presence.online && <span className="sr-only">, en línea</span>}
            </span>
            {time && <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">{time}</span>}
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span
              className={cn(
                "truncate text-xs",
                hasUnread ? "text-zinc-800 dark:text-zinc-200" : "text-zinc-500 dark:text-zinc-400"
              )}
            >
              {inboxPreview(item)}
            </span>
            {hasUnread && (
              <span className={UNREAD_PILL_CLASS}>
                {unread > 99 ? "99+" : unread}
                <span className="sr-only"> sin leer</span>
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}
