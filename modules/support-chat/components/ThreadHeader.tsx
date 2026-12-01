"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SupportAdminThread } from "../types/supportChat";
import { presenceLabel } from "../utils/presence";
import { RestaurantAvatar } from "./RestaurantAvatar";

/** Below `lg` the list and the thread are two screens: this link goes back to the list. */
export function BackToInbox() {
  return (
    <div className="border-b border-zinc-200/60 px-4 py-2 dark:border-white/[0.06] lg:hidden">
      <Link
        href="/dashboard/chat"
        className="inline-flex items-center gap-1.5 rounded-md py-1 text-sm font-medium text-brand-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-brand-lighter"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Todos los restaurantes
      </Link>
    </div>
  );
}

interface ThreadHeaderProps {
  thread: Pick<SupportAdminThread, "establishment" | "owner" | "presence">;
  now?: Date;
}

/** Who the thread is with: logo, name, whether the owner is online, and how to reach them. */
export function ThreadHeader({ thread, now }: ThreadHeaderProps) {
  const { establishment, owner, presence } = thread;
  const contact = [owner?.name, owner?.email, owner?.phone].filter(Boolean).join(" · ");

  return (
    <header className="flex items-center gap-3 border-b border-zinc-200/60 px-4 py-3 dark:border-white/[0.06]">
      <RestaurantAvatar name={establishment.name} logoUrl={establishment.logoUrl} online={presence.online} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{establishment.name}</h2>
        <p className={cn("truncate text-xs", presence.online ? "font-medium text-zinc-800 dark:text-zinc-200" : "text-zinc-500 dark:text-zinc-400")}>
          {presenceLabel(presence, now)}
        </p>
        {/* On a phone the presence line is enough: the contact data comes back from `sm`. */}
        {contact && <p className="hidden truncate text-xs text-zinc-500 dark:text-zinc-400 sm:block">{contact}</p>}
      </div>
    </header>
  );
}
