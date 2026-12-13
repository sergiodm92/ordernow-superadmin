import type { Schemas } from "@/types/api";

/** A message somebody wrote in the contact form of the public site. */
export type ContactMessage = Schemas["ContactMessageDto"];

export type ContactMessageStatus = ContactMessage["status"];

/** What the status tabs filter by: one status, or every message. */
export type ContactMessagesStatusFilter = ContactMessageStatus | "ALL";

/** A 0-based page of the backend (`content`, and the totals the pager needs). */
export interface ContactMessagesPage {
  content: ContactMessage[];
  totalElements: number;
  totalPages: number;
  size: number;
  /** 0-based index of this page. */
  number: number;
}

export interface ContactMessagesQuery {
  page: number;
  size: number;
  status: ContactMessagesStatusFilter;
  /** Text of the name, email or subject; omitted when empty. */
  search?: string;
}
