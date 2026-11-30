import { ApiData, Schemas } from "@/types/api";

export type Notification = Schemas["NotificationResponseDto"];

/** GET /notifications: a 0-based page (`number`, `totalPages`, `totalElements`, `content`). It has no `last` flag. */
export type NotificationPage = ApiData<"/api/v1/notifications", "get">;

/** POST /notifications body. `establishmentId` goes only with `ESTABLISHMENT` (the backend rejects unknown keys). */
export type CreateNotificationPayload = Schemas["CreateNotificationDto"];

export type NotificationAudience = CreateNotificationPayload["type"];
