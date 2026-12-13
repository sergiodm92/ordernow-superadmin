import type { ContactMessage, ContactMessagesPage } from "@/modules/contact-messages/types/contactMessage";

/** GET /contact-messages: a NEW message Ana wrote in the contact form of the public site. */
export const makeContactMessage = (overrides: Partial<ContactMessage> = {}): ContactMessage => ({
  id: 41,
  name: "Ana Gómez",
  email: "ana@example.com",
  subject: "Quiero saber cómo funciona el plan Pro",
  message: "Hola, tengo dos locales y quisiera ver una demo.\nGracias.",
  status: "NEW",
  ipAddress: "190.123.45.67",
  createdAt: "2026-12-12T18:30:00.000Z",
  statusChangedAt: null,
  ...overrides,
});

export const makeContactMessagesPage = (
  content: ContactMessage[],
  overrides: Partial<ContactMessagesPage> = {}
): ContactMessagesPage => ({
  content,
  totalElements: content.length,
  totalPages: content.length === 0 ? 0 : 1,
  size: 20,
  number: 0,
  ...overrides,
});
