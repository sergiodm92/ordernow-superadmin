import api from "@/config/api.axios";
import type { ApiData } from "@/types/api";
import type {
  SupportAdminThread,
  SupportInboxPage,
  SupportInboxTab,
  SupportMessage,
  SupportNotice,
  SupportNoticePayload,
  SupportReadResult,
} from "../types/supportChat";

// Every call words its own failures in Spanish (the screens show them where the admin is looking),
// so the interceptor's toast is skipped: the polls would otherwise stack one toast per failed tick.

/** Rows per inbox page (the backend's default): "Ver más restaurantes" adds one more. */
export const INBOX_PAGE_SIZE = 30;
/** Messages per window of a thread: the latest 40, then 40 more before the oldest one on screen. */
export const THREAD_PAGE_SIZE = 40;

interface InboxQuery {
  page: number;
  size?: number;
  tab?: SupportInboxTab;
  search?: string;
}

/** GET /support-chat/admin/inbox. 0-based pages, every restaurant (with or without a conversation). */
export const getAdminInbox = async ({ page, size = INBOX_PAGE_SIZE, tab = "all", search }: InboxQuery): Promise<SupportInboxPage> => {
  const response = await api.get<{ data: SupportInboxPage }>("/support-chat/admin/inbox", {
    params: { page, size, tab, search: search?.trim() || undefined },
    skipErrorToast: true,
  });
  return response.data.data;
};

/** GET /support-chat/admin/unread: how many conversations have something unread (the sidebar badge). */
export const getAdminUnread = async (): Promise<number> => {
  const response = await api.get<{ data: ApiData<"/api/v1/support-chat/admin/unread", "get"> }>("/support-chat/admin/unread", {
    skipErrorToast: true,
  });
  return response.data.data.conversations;
};

/** One window of a thread, oldest first. With `before`, the messages older than that id. */
export const getAdminThread = async (establishmentId: number, before?: number): Promise<SupportAdminThread> => {
  const response = await api.get<{ data: SupportAdminThread }>(`/support-chat/admin/establishments/${establishmentId}/messages`, {
    params: { limit: THREAD_PAGE_SIZE, before },
    skipErrorToast: true,
  });
  return response.data.data;
};

/** POST: writes to a restaurant, first or not. Answers the stored message. */
export const sendAdminMessage = async (establishmentId: number, body: string): Promise<SupportMessage> => {
  const response = await api.post<{ data: SupportMessage }>(
    `/support-chat/admin/establishments/${establishmentId}/messages`,
    { body },
    { skipErrorToast: true }
  );
  return response.data.data;
};

/** POST: moves the platform's read pointer (one for every super admin) up to that message. */
export const markAdminRead = async (establishmentId: number, upToMessageId: number): Promise<SupportReadResult> => {
  const response = await api.post<{ data: SupportReadResult }>(
    `/support-chat/admin/establishments/${establishmentId}/read`,
    { upToMessageId },
    { skipErrorToast: true }
  );
  return response.data.data;
};

/** PATCH: edits a message the caller wrote. Answers it as it is now. */
export const editSupportMessage = async (messageId: number, body: string): Promise<SupportMessage> => {
  const response = await api.patch<{ data: SupportMessage }>(`/support-chat/messages/${messageId}`, { body }, { skipErrorToast: true });
  return response.data.data;
};

/** DELETE: deletes a message the caller wrote (soft: it stays as a placeholder). Answers it as it is now. */
export const deleteSupportMessage = async (messageId: number): Promise<SupportMessage> => {
  const response = await api.delete<{ data: SupportMessage }>(`/support-chat/messages/${messageId}`, { skipErrorToast: true });
  return response.data.data;
};

/** GET /support-chat/admin/notice: the notice as stored. A turned-off one still answers its text. */
export const getSupportNotice = async (): Promise<SupportNotice> => {
  const response = await api.get<{ data: SupportNotice }>("/support-chat/admin/notice", { skipErrorToast: true });
  return response.data.data;
};

/** PUT: replaces the notice whole (`{ text, enabled }`, nothing else) and answers it as saved. */
export const updateSupportNotice = async (payload: SupportNoticePayload): Promise<SupportNotice> => {
  const response = await api.put<{ data: SupportNotice }>("/support-chat/admin/notice", payload, { skipErrorToast: true });
  return response.data.data;
};
