import type { StatusPillTone } from "@/components/common/StatusPill";
import type { ContactMessage, ContactMessagesStatusFilter, ContactMessageStatus } from "../types/contactMessage";

/** The tabs of the inbox, in the order they are drawn. "Nuevos" is the one the screen opens on. */
export const CONTACT_MESSAGE_STATUS_FILTERS: { value: ContactMessagesStatusFilter; label: string }[] = [
  { value: "NEW", label: "Nuevos" },
  { value: "READ", label: "Leídos" },
  { value: "ARCHIVED", label: "Archivados" },
  { value: "ALL", label: "Todos" },
];

const STATUS_LABELS: Record<ContactMessageStatus, string> = {
  NEW: "Nuevo",
  READ: "Leído",
  ARCHIVED: "Archivado",
};

const STATUS_TONES: Record<ContactMessageStatus, StatusPillTone> = {
  NEW: "warning",
  READ: "success",
  ARCHIVED: "neutral",
};

export const contactMessageStatusLabel = (status: ContactMessageStatus): string => STATUS_LABELS[status] ?? status;

export const contactMessageStatusTone = (status: ContactMessageStatus): StatusPillTone => STATUS_TONES[status] ?? "neutral";

/** "Ana Gómez <ana@example.com>": who wrote, as a mail client says it. */
export const senderLabel = (message: Pick<ContactMessage, "name" | "email">): string => `${message.name} <${message.email}>`;

/** The link that opens the mail client with the answer started: "Re: <subject>" to the email the visitor typed. */
export const replyHref = (message: Pick<ContactMessage, "email" | "subject">): string => {
  const subject = /^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject}`;
  return `mailto:${encodeURIComponent(message.email).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}`;
};

/** "3 mensajes nuevos" / "1 mensaje nuevo": what the sidebar badge says to a screen reader. */
export const newMessagesWords = (count: number): string => `${count} ${count === 1 ? "mensaje nuevo" : "mensajes nuevos"}`;
