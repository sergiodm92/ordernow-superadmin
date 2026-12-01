import { describe, expect, it } from "vitest";
import { SUPPORT_ADMIN_TOPIC, parseSupportEvent, supportThreadTopic } from "@/modules/support-chat/utils/supportEvents";

const frame = (overrides: object = {}) =>
  JSON.stringify({ eventType: "SUPPORT_MESSAGE", establishmentId: 12, messageId: 120, side: "RESTAURANT", createdAt: "2026-12-01T12:00:00Z", ...overrides });

describe("parseSupportEvent", () => {
  it.each(["SUPPORT_MESSAGE", "SUPPORT_MESSAGE_EDITED", "SUPPORT_MESSAGE_DELETED", "SUPPORT_READ"])("reconoce %s", (eventType) => {
    expect(parseSupportEvent(frame({ eventType }))).toMatchObject({ eventType, establishmentId: 12, messageId: 120 });
  });

  it("ignora un eventType que no conoce (el contrato lo exige)", () => {
    expect(parseSupportEvent(frame({ eventType: "SUPPORT_TYPING" }))).toBeNull();
  });

  it("ignora lo que no es JSON o no es un objeto", () => {
    expect(parseSupportEvent("hola")).toBeNull();
    expect(parseSupportEvent("42")).toBeNull();
    expect(parseSupportEvent("null")).toBeNull();
    expect(parseSupportEvent("{}")).toBeNull();
  });
});

describe("topics", () => {
  it("el de toda la bandeja y el de un restaurante", () => {
    expect(SUPPORT_ADMIN_TOPIC).toBe("/topic/support-admin");
    expect(supportThreadTopic(12)).toBe("/topic/support/12");
  });
});
