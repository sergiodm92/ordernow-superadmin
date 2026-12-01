"use client";

import { cn } from "@/lib/utils";
import type { SupportInboxTab } from "../types/supportChat";

interface InboxTabsProps {
  value: SupportInboxTab;
  onChange: (tab: SupportInboxTab) => void;
  /** Conversations with unread messages: "Sin leer (N)". */
  unreadConversations: number | undefined;
}

/** "Todos" | "Sin leer (N)" | "Con mensajes": a segmented control over the same list, like the users' view switch. */
export function InboxTabs({ value, onChange, unreadConversations }: InboxTabsProps) {
  const tabs: { value: SupportInboxTab; label: string }[] = [
    { value: "all", label: "Todos" },
    { value: "unread", label: unreadConversations ? `Sin leer (${unreadConversations})` : "Sin leer" },
    { value: "withMessages", label: "Con mensajes" },
  ];

  return (
    <div
      role="group"
      aria-label="Filtrar conversaciones"
      className="grid grid-cols-3 rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-700/50 dark:bg-zinc-900"
    >
      {tabs.map((tab) => {
        const selected = value === tab.value;
        return (
          <button
            key={tab.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(tab.value)}
            className={cn(
              "truncate rounded-md px-1 py-1.5 text-[11px] font-medium transition-colors sm:px-2 sm:text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background",
              selected
                ? "bg-white text-brand-dark shadow-sm dark:bg-zinc-700 dark:text-brand-lighter"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
