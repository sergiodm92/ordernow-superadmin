import type { Notification, NotificationPage } from "@/modules/notifications/types/notification";

/** A notification as GET /notifications returns it (NotificationResponseDto): written by hand, for the platform. */
export const makeNotification = (overrides: Partial<Notification> = {}): Notification => ({
  id: "3f1c2b7e-9d4a-4c1e-8b2f-5a6d7e8f9a0b",
  title: "Nuevo menú disponible",
  body: "El menú de primavera está activo desde hoy.",
  type: "PLATFORM",
  senderName: "Ana García",
  kind: null,
  data: null,
  establishmentId: null,
  establishmentName: null,
  isRead: false,
  readAt: null,
  createdAt: new Date().toISOString(),
  ...overrides,
});

/** A page as GET /notifications returns it (0-based `number`). */
export const makeNotificationPage = (
  content: Notification[],
  { number = 0, totalPages = 1, totalElements = content.length, size = 10 } = {}
): NotificationPage => ({ content, number, totalPages, totalElements, size });
