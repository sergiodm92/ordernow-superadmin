import type {
  SupportAdminThread,
  SupportInboxItem,
  SupportInboxPage,
  SupportMessage,
  SupportNotice,
} from "@/modules/support-chat/types/supportChat";

/** A message as the platform's thread returns it (SupportMessageDto), written by hand. */
export const makeMessage = (overrides: Partial<SupportMessage> = {}): SupportMessage => ({
  id: 100,
  establishmentId: 12,
  side: "RESTAURANT",
  author: { id: "owner-1", name: "Juan Pérez" },
  mine: false,
  body: "Hola, ¿pueden ayudarme con la facturación?",
  attachment: null,
  broadcast: null,
  editedAt: null,
  deletedAt: null,
  createdAt: "2026-12-01T12:00:00.000Z",
  canEdit: false,
  canDelete: false,
  ...overrides,
});

/** A message the signed-in super admin wrote. */
export const makeMine = (overrides: Partial<SupportMessage> = {}): SupportMessage =>
  makeMessage({
    side: "PLATFORM",
    author: { id: "admin-1", name: "Sergio Root" },
    mine: true,
    body: "Hola Juan, ya lo vemos.",
    canEdit: true,
    canDelete: true,
    ...overrides,
  });

export const makeThread = (overrides: Partial<SupportAdminThread> = {}): SupportAdminThread => ({
  messages: [],
  hasMore: false,
  otherReadUpTo: 0,
  readUpTo: 0,
  establishment: { id: 12, name: "La Parrilla del Sur", logoUrl: null, city: "Buenos Aires" },
  owner: { id: "owner-1", name: "Juan Pérez", email: "juan@laparrilla.com", phone: "+54 11 5555-0101" },
  presence: { online: false, lastSeenAt: null },
  ...overrides,
});

/** A row of the platform's inbox (SupportInboxItemDto). */
export const makeInboxItem = (overrides: Partial<SupportInboxItem> = {}): SupportInboxItem => ({
  establishment: { id: 12, name: "La Parrilla del Sur", logoUrl: null, city: "Buenos Aires" },
  owner: { id: "owner-1", name: "Juan Pérez", email: "juan@laparrilla.com", phone: null },
  lastMessage: {
    id: 100,
    side: "RESTAURANT",
    preview: "Hola, ¿pueden ayudarme con la facturación?",
    hasAttachment: false,
    attachmentKind: null,
    deleted: false,
    createdAt: "2026-12-01T12:00:00.000Z",
  },
  lastMessageAt: "2026-12-01T12:00:00.000Z",
  unread: 0,
  presence: { online: false, lastSeenAt: null },
  ...overrides,
});

export const makeInboxPage = (
  content: SupportInboxItem[],
  { number = 0, totalPages = 1, totalElements = content.length, size = 30 } = {}
): SupportInboxPage => ({ content, number, totalPages, totalElements, size });

/** The notice as GET /support-chat/admin/notice answers it. */
export const makeNotice = (overrides: Partial<SupportNotice> = {}): SupportNotice => ({
  text: "Atendemos de lunes a viernes de 9 a 18 h.",
  enabled: true,
  updatedAt: "2026-12-01T15:30:00.000Z",
  updatedBy: { id: "admin-1", name: "Ana Root" },
  ...overrides,
});
