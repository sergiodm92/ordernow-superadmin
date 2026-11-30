"use client";

import { useState } from "react";
import { Bell, BellOff, CheckCheck } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateNotificationDialog } from "@/modules/notifications/components/CreateNotificationDialog";
import { NotificationItem } from "@/modules/notifications/components/NotificationItem";
import {
  NOTIFICATIONS_PAGE_SIZE,
  useMarkAllAsRead,
  useMarkAsRead,
  useNotificationsPage,
  useUnreadCount,
} from "@/modules/notifications/hooks/useNotifications";

export default function NotificationsPage() {
  const [page, setPage] = useState(0);
  const { data, isPending, isError, isPlaceholderData, refetch } = useNotificationsPage(page, NOTIFICATIONS_PAGE_SIZE);
  const { data: unreadCount } = useUnreadCount();
  const markAsRead = useMarkAsRead();
  const markAllAsRead = useMarkAllAsRead();

  const notifications = data?.content ?? [];
  const totalPages = data?.totalPages ?? 0;

  const subtitle =
    unreadCount === undefined
      ? "Los avisos que recibes y los que envías a la plataforma."
      : unreadCount === 0
        ? "Estás al día: no tienes notificaciones sin leer."
        : `Tienes ${unreadCount} ${unreadCount === 1 ? "notificación sin leer" : "notificaciones sin leer"}.`;

  const renderBody = () => {
    if (isPending) {
      return (
        <div className="space-y-3 p-4" aria-hidden="true" data-testid="notifications-skeleton">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-16 w-full" />
          ))}
        </div>
      );
    }
    if (isError) {
      return <ErrorState message="No se pudieron cargar las notificaciones." onRetry={() => refetch()} />;
    }
    if (notifications.length === 0) {
      return (
        <EmptyState
          icon={BellOff}
          title="Sin notificaciones"
          message="Cuando haya avisos para ti, aparecerán aquí."
        />
      );
    }
    return (
      <ul>
        {notifications.map((notification) => (
          <NotificationItem
            key={notification.id}
            notification={notification}
            onMarkAsRead={(id) => markAsRead.mutate(id)}
          />
        ))}
      </ul>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notificaciones"
        subtitle={subtitle}
        icon={Bell}
        actions={
          <>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => markAllAsRead.mutate()}
              disabled={unreadCount === 0 || markAllAsRead.isPending}
            >
              <CheckCheck className="mr-2 h-4 w-4" aria-hidden="true" />
              Marcar todas como leídas
            </Button>
            <CreateNotificationDialog />
          </>
        }
      />

      <GlassCard className="overflow-hidden">{renderBody()}</GlassCard>

      <Pager page={page} totalPages={totalPages} onPageChange={setPage} disabled={isPlaceholderData} className="mt-0" />
    </div>
  );
}
