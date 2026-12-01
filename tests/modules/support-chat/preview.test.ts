import { describe, expect, it } from "vitest";
import { clampPreview, inboxPreview, initialsOf } from "@/modules/support-chat/utils/preview";
import { makeInboxItem } from "../../helpers/supportChat";

describe("inboxPreview", () => {
  it("el último mensaje del restaurante se muestra tal cual", () => {
    expect(inboxPreview(makeInboxItem())).toBe("Hola, ¿pueden ayudarme con la facturación?");
  });

  it("lo último que escribió la plataforma lleva 'Vos: '", () => {
    const item = makeInboxItem({
      lastMessage: { ...makeInboxItem().lastMessage!, side: "PLATFORM", preview: "Ya lo vemos" },
    });
    expect(inboxPreview(item)).toBe("Vos: Ya lo vemos");
  });

  it("un mensaje eliminado, sin 'Vos: ' aunque lo haya escrito la plataforma", () => {
    const item = makeInboxItem({
      lastMessage: { ...makeInboxItem().lastMessage!, side: "PLATFORM", preview: null, deleted: true },
    });
    expect(inboxPreview(item)).toBe("Se eliminó este mensaje");
  });

  it("sin conversación: 'Sin mensajes todavía'", () => {
    expect(inboxPreview(makeInboxItem({ lastMessage: null, lastMessageAt: null }))).toBe("Sin mensajes todavía");
  });

  it("los saltos de línea se aplanan: la vista previa es una sola línea", () => {
    const item = makeInboxItem({ lastMessage: { ...makeInboxItem().lastMessage!, preview: "uno\n\n  dos" } });
    expect(inboxPreview(item)).toBe("uno dos");
  });
});

describe("clampPreview", () => {
  it("deja intacto lo que entra en 90 caracteres", () => {
    expect(clampPreview("hola")).toBe("hola");
    expect(clampPreview("a".repeat(90))).toBe("a".repeat(90));
  });

  it("corta en 90 en total, con puntos suspensivos, contando puntos de código", () => {
    const cut = clampPreview("😀".repeat(120));
    expect(Array.from(cut)).toHaveLength(90);
    expect(cut.endsWith("…")).toBe(true);
  });

  it("sin texto queda vacío", () => {
    expect(clampPreview(null)).toBe("");
  });
});

describe("initialsOf", () => {
  it("dos iniciales de las dos primeras palabras", () => {
    expect(initialsOf("La Parrilla del Sur")).toBe("LP");
    expect(initialsOf("  pizzería   napoli ")).toBe("PN");
  });

  it("una sola palabra: sus dos primeras letras", () => {
    expect(initialsOf("Napoli")).toBe("NA");
  });

  it("sin nombre no queda vacío", () => {
    expect(initialsOf("   ")).toBe("?");
  });
});
