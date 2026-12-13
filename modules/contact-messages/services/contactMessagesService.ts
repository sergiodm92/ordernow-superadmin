import api from "@/config/api.axios";
import type { ApiData } from "@/types/api";
import type { ContactMessage, ContactMessagesPage, ContactMessagesQuery, ContactMessageStatus } from "../types/contactMessage";

export const CONTACT_MESSAGES_PAGE_SIZE = 20;

const BASE = "/contact-messages";

// A bigint id can reach the wire as a string.
const toMessage = (raw: ContactMessage): ContactMessage => ({ ...raw, id: Number(raw.id) });

/** One page of the messages of the contact form (0-based, newest first). An empty `search` is not sent. */
export const getContactMessagesPageService = async (query: ContactMessagesQuery): Promise<ContactMessagesPage> => {
  const { search, ...rest } = query;
  const response = await api.get<{ data: ApiData<"/api/v1/contact-messages", "get"> }>(BASE, {
    params: { ...rest, ...(search ? { search } : {}) },
  });
  const page = response.data.data;
  return { ...page, content: Array.isArray(page.content) ? page.content.map(toMessage) : [] };
};

/**
 * How many messages wait to be read: the badge of the sidebar. Polled, so it never toasts: a backend without the
 * route (404) or a session that ended would stack one toast per tick.
 */
export const getNewContactMessagesCountService = async (): Promise<number> => {
  const response = await api.get<{ data: ApiData<"/api/v1/contact-messages/new-count", "get"> }>(`${BASE}/new-count`, {
    skipErrorToast: true,
  });
  return Number(response.data.data.newMessages) || 0;
};

/** Moves a message to `status` (any to any) and answers it as the backend now has it. */
export const updateContactMessageStatusService = async (id: number, status: ContactMessageStatus): Promise<ContactMessage> => {
  const response = await api.patch<{ data: ContactMessage }>(`${BASE}/${id}`, { status });
  return toMessage(response.data.data);
};

/** Deletes a message for good (spam, a test). It cannot be undone. */
export const deleteContactMessageService = async (id: number): Promise<void> => {
  await api.delete(`${BASE}/${id}`);
};
