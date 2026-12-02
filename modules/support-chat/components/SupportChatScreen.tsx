"use client";

import { useSearchParams } from "next/navigation";
import { MessagesSquare } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { GlassCard } from "@/components/common/GlassCard";
import { PageHeader } from "@/components/common/PageHeader";
import { cn } from "@/lib/utils";
import { InboxPane } from "./InboxPane";
import { SupportNoticeDialog } from "./SupportNoticeDialog";
import { ThreadPane } from "./ThreadPane";

/** The open restaurant lives in the URL (`?restaurante=<id>`): a positive integer, or nothing. */
export const parseEstablishmentId = (value: string | null): number | null => {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/**
 * "Chat con restaurantes": the list of restaurants (22rem) and the open thread side by side from `lg`;
 * below it, one or the other.
 */
export function SupportChatScreen() {
  const selectedId = parseEstablishmentId(useSearchParams().get("restaurante"));

  return (
    <div className="space-y-4 lg:space-y-6">
      {/* With a thread open on a phone, every pixel of height goes to the conversation. */}
      <PageHeader
        title="Chat con restaurantes"
        subtitle="Las conversaciones con los restaurantes. Escribile a cualquiera de ellos, o respondé a quien te escribió."
        icon={MessagesSquare}
        actions={<SupportNoticeDialog />}
        className={selectedId ? "hidden lg:flex" : undefined}
      />

      <GlassCard
        className={cn(
          "flex overflow-hidden",
          selectedId ? "h-[calc(100dvh-8.5rem)]" : "h-[calc(100dvh-14rem)]",
          "min-h-[28rem] lg:h-[calc(100dvh-12rem)]"
        )}
      >
        <section
          aria-label="Restaurantes"
          className={cn(
            "min-w-0 flex-1 flex-col lg:flex lg:w-[22rem] lg:flex-none lg:border-r lg:border-zinc-200/60 lg:dark:border-white/[0.06]",
            selectedId ? "hidden" : "flex"
          )}
        >
          <InboxPane selectedId={selectedId} />
        </section>

        <section aria-label="Conversación" className={cn("min-w-0 flex-1 flex-col lg:flex", selectedId ? "flex" : "hidden")}>
          {selectedId ? (
            <ThreadPane key={selectedId} establishmentId={selectedId} />
          ) : (
            <EmptyState
              icon={MessagesSquare}
              title="Elegí un restaurante"
              message="Abrí una conversación de la lista, o buscá un restaurante para escribirle primero."
              className="flex-1"
            />
          )}
        </section>
      </GlassCard>
    </div>
  );
}
