import api from "@/config/api.axios";
import { ApiData } from "@/types/api";
import { CreateNotificationPayload, NotificationPage } from "../types/notification";

// Reads (the list, the bell's count) and the two mark-as-read calls show their own failure in the
// panel, in Spanish: the interceptor's toast with the backend's (English) text is skipped.

/** One page of the caller's inbox, newest first. GET /notifications is 0-based, like the panel's pager. */
export const getNotifications = async (page: number, size: number): Promise<NotificationPage> => {
  const response = await api.get<{ data: NotificationPage }>("/notifications", {
    params: { page, size },
    skipErrorToast: true,
  });
  return response.data.data;
};

export const getUnreadCount = async (): Promise<number> => {
  const response = await api.get<{ data: ApiData<"/api/v1/notifications/unread-count", "get"> }>(
    "/notifications/unread-count",
    { skipErrorToast: true }
  );
  return response.data.data;
};

export const markAsRead = async (id: string): Promise<void> => {
  await api.put(`/notifications/${id}/read`, null, { skipErrorToast: true });
};

export const markAllAsRead = async (): Promise<void> => {
  await api.put("/notifications/read-all", null, { skipErrorToast: true });
};

/** The caller words a failure itself (403 and 404 mean different things there). */
export const createNotification = async (payload: CreateNotificationPayload): Promise<void> => {
  await api.post("/notifications", payload, { skipErrorToast: true });
};
