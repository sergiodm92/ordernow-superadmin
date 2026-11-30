"use client";

import { BellOff, CheckCheck, Loader2 } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useMarkAllAsRead, useMarkAsRead, useNotificationsInbox, useUnreadCount } from "../hooks/useNotifications";
import { NotificationItem } from "./NotificationItem";

interface NotificationListProps {
  maxHeight?: string;
}

/** The inbox inside the bell's popover: newest first, "Cargar más" for older ones. */
export function NotificationList({ maxHeight = "400px" }: NotificationListProps) {
  const inbox = useNotificationsInbox();
  const { data: unreadCount } = useUnreadCount();
  const markAsRead = useMarkAsRead();
  const markAllAsRead = useMarkAllAsRead();

  const notifications = inbox.data?.pages.flatMap((page) => page.content) ?? [];

  const renderBody = () => {
    if (inbox.isPending) {
      return (
        <div className="space-y-3 p-4" aria-hidden="true" data-testid="notification-list-skeleton">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-14 w-full" />
          ))}
        </div>
      );
    }
    if (inbox.isError) {
      return <ErrorState message="No se pudieron cargar las notificaciones." onRetry={() => inbox.refetch()} />;
    }
    if (notifications.length === 0) {
      return (
        <EmptyState
          icon={BellOff}
          title="Sin notificaciones"
          message="Cuando haya avisos para ti, aparecerán aquí."
          className="py-8"
        />
      );
    }
    return (
      <>
        <ul>
          {notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onMarkAsRead={(id) => markAsRead.mutate(id)}
            />
          ))}
        </ul>
        {inbox.hasNextPage && (
          <div className="px-4 py-2 text-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => inbox.fetchNextPage()}
              disabled={inbox.isFetchingNextPage}
              className="text-xs"
            >
              {inbox.isFetchingNextPage && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              {inbox.isFetchingNextPage ? "Cargando..." : "Cargar más"}
            </Button>
          </div>
        )}
      </>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between border-b border-zinc-200/60 px-4 py-2 dark:border-white/[0.06]">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Notificaciones</h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => markAllAsRead.mutate()}
          disabled={unreadCount === 0 || markAllAsRead.isPending}
          className="h-7 px-2 text-xs"
        >
          <CheckCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          Marcar todas como leídas
        </Button>
      </div>
      <ScrollArea style={{ maxHeight }}>{renderBody()}</ScrollArea>
    </div>
  );
}
