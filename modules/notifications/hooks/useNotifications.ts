import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import { getNotifications, getUnreadCount, markAllAsRead, markAsRead } from "../services/notificationService";
import type { Notification, NotificationPage } from "../types/notification";

/** Prefix of every notifications query: invalidate it to refresh the bell, the popover and the page. */
export const NOTIFICATIONS_QUERY_KEY = "notifications";
export const UNREAD_COUNT_QUERY_KEY = [NOTIFICATIONS_QUERY_KEY, "unread-count"] as const;
const PAGE_QUERY_KEY = [NOTIFICATIONS_QUERY_KEY, "page"] as const;
const INBOX_QUERY_KEY = [NOTIFICATIONS_QUERY_KEY, "inbox"] as const;

/** How often the bell asks the backend for the unread count. */
export const UNREAD_COUNT_POLL_MS = 60_000;

/** Rows per page, both in the popover (infinite) and in the notifications page. */
export const NOTIFICATIONS_PAGE_SIZE = 10;

/**
 * The bell's badge: the caller's unread count, asked every minute and again when the tab regains
 * focus. It does not poll while the tab is hidden, and stops for good when the backend refuses it
 * (401/403: the account lacks `notification:read`, asking again cannot change that). Every bell on
 * screen (sidebar and mobile header) shares this one query.
 */
export const useUnreadCount = () =>
  useQuery({
    queryKey: UNREAD_COUNT_QUERY_KEY,
    queryFn: getUnreadCount,
    refetchInterval: (query) => {
      const status = getApiErrorStatus(query.state.error);
      return status === 401 || status === 403 ? false : UNREAD_COUNT_POLL_MS;
    },
    refetchIntervalInBackground: false,
  });

/** One page (0-based) of the inbox for the notifications page. The previous page stays while the next loads. */
export const useNotificationsPage = (page: number, size: number = NOTIFICATIONS_PAGE_SIZE) =>
  useQuery({
    queryKey: [...PAGE_QUERY_KEY, { page, size }],
    queryFn: () => getNotifications(page, size),
    placeholderData: keepPreviousData,
  });

/** The inbox for the bell's popover: pages pile up with "Cargar más". Only fetches while `enabled`. */
export const useNotificationsInbox = (enabled = true, size: number = NOTIFICATIONS_PAGE_SIZE) =>
  useInfiniteQuery({
    queryKey: [...INBOX_QUERY_KEY, { size }],
    queryFn: ({ pageParam }) => getNotifications(pageParam, size),
    initialPageParam: 0,
    // The backend's page has no `last` flag: there is a next page while `number` is not the last index.
    getNextPageParam: (last) => (last.number + 1 < last.totalPages ? last.number + 1 : undefined),
    enabled,
  });

/** Applies `update` to every cached notification (page and popover caches alike). */
const patchNotifications = (client: QueryClient, update: (notification: Notification) => Notification) => {
  client.setQueriesData<NotificationPage>({ queryKey: PAGE_QUERY_KEY }, (page: NotificationPage | undefined) =>
    page ? { ...page, content: page.content.map(update) } : page
  );
  client.setQueriesData<InfiniteData<NotificationPage, number>>(
    { queryKey: INBOX_QUERY_KEY },
    (inbox: InfiniteData<NotificationPage, number> | undefined) =>
      inbox ? { ...inbox, pages: inbox.pages.map((page) => ({ ...page, content: page.content.map(update) })) } : inbox
  );
};

/**
 * Marks one notification as read. The screens change at once (optimistic: the row loses its unread
 * look and the badge drops by one); the backend's answer then refreshes everything, and a failure
 * puts the row back.
 */
export const useMarkAsRead = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => markAsRead(id),
    onMutate: async (id) => {
      // A refetch already in flight would land after this and bring the old state back.
      await client.cancelQueries({ queryKey: [NOTIFICATIONS_QUERY_KEY] });
      const readAt = new Date().toISOString();
      patchNotifications(client, (n) => (n.id === id && !n.isRead ? { ...n, isRead: true, readAt } : n));
      client.setQueryData<number>(UNREAD_COUNT_QUERY_KEY, (count: number | undefined) =>
        count === undefined ? count : Math.max(0, count - 1)
      );
    },
    onError: () => {
      toast.error("No se pudo marcar la notificación como leída.");
    },
    onSettled: () => client.invalidateQueries({ queryKey: [NOTIFICATIONS_QUERY_KEY] }),
  });
};

/** Marks the whole inbox as read (optimistic, like `useMarkAsRead`). */
export const useMarkAllAsRead = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: () => markAllAsRead(),
    onMutate: async () => {
      await client.cancelQueries({ queryKey: [NOTIFICATIONS_QUERY_KEY] });
      const readAt = new Date().toISOString();
      patchNotifications(client, (n) => (n.isRead ? n : { ...n, isRead: true, readAt }));
      client.setQueryData<number>(UNREAD_COUNT_QUERY_KEY, 0);
    },
    onError: () => {
      toast.error("No se pudieron marcar las notificaciones como leídas.");
    },
    onSettled: () => client.invalidateQueries({ queryKey: [NOTIFICATIONS_QUERY_KEY] }),
  });
};
