import { describe, expect, it } from "vitest";
import {
  CONTACT_MESSAGE_STATUS_FILTERS,
  contactMessageStatusLabel,
  contactMessageStatusTone,
  newMessagesWords,
  replyHref,
  senderLabel,
} from "@/modules/contact-messages/utils/contactMessageLabels";

describe("contactMessageLabels", () => {
  it("las pestañas van Nuevos, Leídos, Archivados y Todos, y abre en Nuevos", () => {
    expect(CONTACT_MESSAGE_STATUS_FILTERS.map((filter) => filter.value)).toEqual(["NEW", "READ", "ARCHIVED", "ALL"]);
    expect(CONTACT_MESSAGE_STATUS_FILTERS.map((filter) => filter.label)).toEqual(["Nuevos", "Leídos", "Archivados", "Todos"]);
  });

  it("cada estado tiene su rótulo y su color; uno desconocido no rompe", () => {
    expect(contactMessageStatusLabel("NEW")).toBe("Nuevo");
    expect(contactMessageStatusLabel("READ")).toBe("Leído");
    expect(contactMessageStatusLabel("ARCHIVED")).toBe("Archivado");
    expect(contactMessageStatusTone("NEW")).toBe("warning");
    expect(contactMessageStatusTone("ARCHIVED")).toBe("neutral");
    expect(contactMessageStatusLabel("OTHER" as never)).toBe("OTHER");
    expect(contactMessageStatusTone("OTHER" as never)).toBe("neutral");
  });

  it("senderLabel dice quién escribió como lo hace un cliente de correo", () => {
    expect(senderLabel({ name: "Ana Gómez", email: "ana@example.com" })).toBe("Ana Gómez <ana@example.com>");
  });

  it("replyHref arma el mailto con «Re: asunto» escapado, sin repetir el Re:", () => {
    expect(replyHref({ email: "ana@example.com", subject: "Plan Pro & demo?" })).toBe(
      "mailto:ana@example.com?subject=Re%3A%20Plan%20Pro%20%26%20demo%3F"
    );
    expect(replyHref({ email: "ana@example.com", subject: "RE: hola" })).toBe("mailto:ana@example.com?subject=RE%3A%20hola");
  });

  it("replyHref no deja que un asunto o un email raro agregue otros campos al mailto", () => {
    const href = replyHref({ email: "ana@example.com", subject: "x&bcc=otro@example.com" });
    expect(href).not.toContain("&bcc");
    expect(new URL(href).searchParams.get("bcc")).toBeNull();
  });

  it("newMessagesWords usa el singular con uno", () => {
    expect(newMessagesWords(1)).toBe("1 mensaje nuevo");
    expect(newMessagesWords(3)).toBe("3 mensajes nuevos");
  });
});
