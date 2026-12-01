import type { ApiData, Schemas } from "@/types/api";

export type SupportChatSide = Schemas["SupportChatSide"];
export type SupportMessage = Schemas["SupportMessageDto"];
export type SupportPresence = Schemas["SupportPresenceDto"];
export type SupportInboxItem = Schemas["SupportInboxItemDto"];
export type SupportInboxTab = Schemas["SupportInboxTab"];
export type SupportReadResult = Schemas["SupportReadResultDto"];

/** GET /support-chat/admin/inbox: a 0-based page of 30 (`number`, `totalPages`, `content`). */
export type SupportInboxPage = ApiData<"/api/v1/support-chat/admin/inbox", "get">;

/** GET /support-chat/admin/establishments/:id/messages: a window of the thread, oldest first, plus who it is with. */
export type SupportAdminThread = Schemas["SupportAdminThreadDto"];

/** The four frames of `/topic/support-admin` and `/topic/support/{id}`. They carry no text: the screen reads again. */
export type SupportEventType =
  | "SUPPORT_MESSAGE"
  | "SUPPORT_MESSAGE_EDITED"
  | "SUPPORT_MESSAGE_DELETED"
  | "SUPPORT_READ";

export interface SupportEvent {
  eventType: SupportEventType;
  establishmentId: number;
  messageId: number;
  side: SupportChatSide;
  createdAt: string;
}
