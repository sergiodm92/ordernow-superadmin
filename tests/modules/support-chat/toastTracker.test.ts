import { describe, expect, it } from "vitest";
import { createToastTracker, nextAnnouncement } from "@/modules/support-chat/utils/toastTracker";
import { makeInboxItem } from "../../helpers/supportChat";

const row = (establishmentId: number, name: string, messageId: number, unread: number, preview = "hola") =>
  makeInboxItem({
    establishment: { id: establishmentId, name, logoUrl: null, city: null },
    unread,
    lastMessage: { ...makeInboxItem().lastMessage!, id: messageId, preview },
  });

/** Runs the first read (what the page found when it loaded) and returns the state to continue from. */
const loaded = (rows: ReturnType<typeof row>[]) => nextAnnouncement(createToastTracker(), rows, null).state;

describe("nextAnnouncement", () => {
  it("la primera lectura es lo que ya estaba al cargar la página: no se anuncia", () => {
    const { announcement } = nextAnnouncement(createToastTracker(), [row(1, "Napoli", 50, 3)], null);
    expect(announcement).toBeNull();
  });

  it("un mensaje nuevo de un restaurante: 'Mensaje de <Restaurante>' con su vista previa", () => {
    const state = loaded([]);
    const { announcement } = nextAnnouncement(state, [row(1, "Napoli", 60, 1, "¿Me ayudan con el pago?")], null);
    expect(announcement).toEqual({
      kind: "single",
      establishmentId: 1,
      establishmentName: "Napoli",
      messageId: 60,
      preview: "¿Me ayudan con el pago?",
    });
  });

  it("no se vuelve a anunciar lo ya anunciado: una relectura tras reconectar no repite el aviso", () => {
    const first = nextAnnouncement(loaded([]), [row(1, "Napoli", 60, 1)], null);
    expect(first.announcement).not.toBeNull();
    const again = nextAnnouncement(first.state, [row(1, "Napoli", 60, 1)], null);
    expect(again.announcement).toBeNull();
  });

  it("lo que ya estaba sin leer al cargar no se anuncia, pero un mensaje posterior de esa misma charla sí", () => {
    const state = loaded([row(1, "Napoli", 50, 2)]);
    expect(nextAnnouncement(state, [row(1, "Napoli", 50, 2)], null).announcement).toBeNull();
    const { announcement } = nextAnnouncement(state, [row(1, "Napoli", 61, 3, "otro más")], null);
    expect(announcement).toMatchObject({ kind: "single", establishmentName: "Napoli", messageId: 61, preview: "otro más" });
  });

  it("varias conversaciones nuevas a la vez: 'Tenés N mensajes nuevos de restaurantes' con N = mensajes nuevos", () => {
    const state = loaded([]);
    const { announcement } = nextAnnouncement(state, [row(1, "Napoli", 60, 2), row(2, "Kaze", 61, 1)], null);
    expect(announcement).toEqual({ kind: "many", count: 3, messageId: 61 });
  });

  it("la conversación abierta en pantalla no se anuncia, y tampoco después cuando se sale de ella", () => {
    const state = loaded([]);
    const rows = [row(1, "Napoli", 60, 1)];
    const open = nextAnnouncement(state, rows, 1);
    expect(open.announcement).toBeNull();
    expect(nextAnnouncement(open.state, rows, null).announcement).toBeNull();
  });

  it("si hay una abierta y otra no, solo se anuncia la otra", () => {
    const state = loaded([]);
    const { announcement } = nextAnnouncement(state, [row(1, "Napoli", 60, 1), row(2, "Kaze", 61, 1)], 1);
    expect(announcement).toMatchObject({ kind: "single", establishmentId: 2 });
  });

  it("lo último que escribió la plataforma (un colega) no se anuncia", () => {
    const state = loaded([]);
    const colleague = makeInboxItem({
      establishment: { id: 3, name: "Heladería", logoUrl: null, city: null },
      unread: 1,
      lastMessage: { ...makeInboxItem().lastMessage!, id: 70, side: "PLATFORM" },
    });
    expect(nextAnnouncement(state, [colleague], null).announcement).toBeNull();
  });

  it("un mensaje eliminado no se anuncia", () => {
    const state = loaded([]);
    const deleted = makeInboxItem({ unread: 1, lastMessage: { ...makeInboxItem().lastMessage!, id: 80, deleted: true, preview: null } });
    expect(nextAnnouncement(state, [deleted], null).announcement).toBeNull();
  });

  it("la vista previa se acota a 90 caracteres", () => {
    const state = loaded([]);
    const { announcement } = nextAnnouncement(state, [row(1, "Napoli", 60, 1, "x".repeat(200))], null);
    expect(announcement?.kind === "single" && Array.from(announcement.preview).length).toBe(90);
  });
});
