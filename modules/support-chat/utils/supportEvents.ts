import type { SupportEvent, SupportEventType } from "../types/supportChat";

export const SUPPORT_ADMIN_TOPIC = "/topic/support-admin";
export const supportThreadTopic = (establishmentId: number): string => `/topic/support/${establishmentId}`;

const KNOWN_TYPES: ReadonlySet<string> = new Set<SupportEventType>([
  "SUPPORT_MESSAGE",
  "SUPPORT_MESSAGE_EDITED",
  "SUPPORT_MESSAGE_DELETED",
  "SUPPORT_READ",
]);

/** A frame of the support topics, or null when it is not JSON or its `eventType` is one this client does not know. */
export const parseSupportEvent = (body: string): SupportEvent | null => {
  try {
    const data: unknown = JSON.parse(body);
    if (typeof data !== "object" || data === null) return null;
    const event = data as Partial<SupportEvent>;
    if (typeof event.eventType !== "string" || !KNOWN_TYPES.has(event.eventType)) return null;
    return event as SupportEvent;
  } catch {
    return null;
  }
};
