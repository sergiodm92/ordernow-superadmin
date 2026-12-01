"use client";

import { useState } from "react";
import { MessageSquareOff, Store } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { FilterBar } from "@/components/common/FilterBar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useAdminInbox, useAdminUnread } from "../hooks/useSupportQueries";
import type { SupportInboxTab } from "../types/supportChat";
import { InboxRow } from "./InboxRow";
import { InboxTabs } from "./InboxTabs";

export const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_MAX_LENGTH = 100;

interface InboxPaneProps {
  selectedId: number | null;
}

const emptyMessage = (search: string, tab: SupportInboxTab): string => {
  if (search) return `Ningún restaurante coincide con «${search}».`;
  if (tab === "unread") return "No hay mensajes sin leer.";
  if (tab === "withMessages") return "Todavía no hay conversaciones.";
  return "Todavía no hay restaurantes.";
};

/** The list of restaurants: search (debounced), the three tabs and "Ver más restaurantes". */
export function InboxPane({ selectedId }: InboxPaneProps) {
  const [searchText, setSearchText] = useState("");
  const [tab, setTab] = useState<SupportInboxTab>("all");
  const search = useDebouncedValue(searchText.trim(), SEARCH_DEBOUNCE_MS);

  const inbox = useAdminInbox(search, tab);
  const { data: unreadConversations } = useAdminUnread();
  const items = inbox.data?.items ?? [];

  const renderList = () => {
    if (inbox.isPending) {
      return (
        <div className="space-y-4 p-4" aria-hidden="true" data-testid="inbox-skeleton">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      );
    }
    if (inbox.isError && items.length === 0) {
      return <ErrorState message="No se pudieron cargar los restaurantes." onRetry={() => inbox.refetch()} />;
    }
    if (items.length === 0) {
      return (
        <EmptyState
          icon={tab === "unread" || search ? MessageSquareOff : Store}
          message={emptyMessage(search, tab)}
          className="py-10"
        />
      );
    }
    return (
      <>
        <ul>
          {items.map((item) => (
            <InboxRow key={item.establishment.id} item={item} selected={item.establishment.id === selectedId} />
          ))}
        </ul>
        {inbox.hasNextPage && (
          <div className="flex justify-center p-3">
            <Button variant="outline" size="sm" onClick={() => inbox.fetchNextPage()} disabled={inbox.isFetchingNextPage}>
              {inbox.isFetchingNextPage ? "Cargando…" : "Ver más restaurantes"}
            </Button>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-3 border-b border-zinc-200/60 p-3 dark:border-white/[0.06]">
        <FilterBar
          searchValue={searchText}
          onSearchChange={setSearchText}
          searchPlaceholder="Buscar restaurante o dueño"
          searchMaxLength={SEARCH_MAX_LENGTH}
          className="[&>div]:min-w-0"
        />
        <InboxTabs value={tab} onChange={setTab} unreadConversations={unreadConversations} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" aria-label="Restaurantes" aria-busy={inbox.isFetching && !inbox.isPending}>
        {renderList()}
      </div>
    </div>
  );
}
