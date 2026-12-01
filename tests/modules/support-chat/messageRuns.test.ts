import { describe, expect, it } from "vitest";
import {
  authorName,
  buildTimeline,
  deletedMessageText,
  highestIncomingId,
  isSeen,
} from "@/modules/support-chat/utils/messageRuns";
import { makeMessage, makeMine } from "../../helpers/supportChat";

const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const NOW = new Date(2026, 11, 1, 15, 30);

const kinds = (entries: ReturnType<typeof buildTimeline>) =>
  entries.map((entry) => (entry.kind === "day" ? `day:${entry.label}` : `msg:${entry.message.id}${entry.startsRun ? "*" : ""}`));

describe("buildTimeline", () => {
  it("un separador por día y los mensajes consecutivos del mismo autor forman una tanda", () => {
    const timeline = buildTimeline(
      [
        makeMessage({ id: 1, createdAt: at(2026, 12, 1, 9, 0) }),
        makeMessage({ id: 2, createdAt: at(2026, 12, 1, 9, 1) }),
        makeMine({ id: 3, createdAt: at(2026, 12, 1, 9, 2) }),
        makeMessage({ id: 4, createdAt: at(2026, 12, 1, 9, 3) }),
      ],
      NOW
    );
    expect(kinds(timeline)).toEqual(["day:Hoy", "msg:1*", "msg:2", "msg:3*", "msg:4*"]);
  });

  it("al cambiar de día se corta la tanda aunque sea el mismo autor", () => {
    const timeline = buildTimeline(
      [
        makeMessage({ id: 1, createdAt: at(2026, 11, 30, 23, 58) }),
        makeMessage({ id: 2, createdAt: at(2026, 12, 1, 0, 2) }),
      ],
      NOW
    );
    expect(kinds(timeline)).toEqual(["day:Ayer", "msg:1*", "day:Hoy", "msg:2*"]);
  });

  it("dos supers distintos del lado de la plataforma son tandas distintas (el nombre se repite)", () => {
    const timeline = buildTimeline(
      [
        makeMessage({ id: 1, side: "PLATFORM", author: { id: "admin-2", name: "Lucía" }, createdAt: at(2026, 12, 1, 9) }),
        makeMessage({ id: 2, side: "PLATFORM", author: { id: "admin-3", name: "Pablo" }, createdAt: at(2026, 12, 1, 9, 1) }),
      ],
      NOW
    );
    expect(kinds(timeline)).toEqual(["day:Hoy", "msg:1*", "msg:2*"]);
  });

  it("un autor borrado (author null) del mismo lado sigue formando tanda consigo mismo", () => {
    const timeline = buildTimeline(
      [
        makeMessage({ id: 1, author: null, createdAt: at(2026, 12, 1, 9) }),
        makeMessage({ id: 2, author: null, createdAt: at(2026, 12, 1, 9, 1) }),
      ],
      NOW
    );
    expect(kinds(timeline)).toEqual(["day:Hoy", "msg:1*", "msg:2"]);
  });

  it("una conversación vacía no dibuja nada", () => {
    expect(buildTimeline([], NOW)).toEqual([]);
  });
});

describe("authorName y deletedMessageText", () => {
  it("el nombre real del autor; sin autor, OrderNow para la plataforma y el dueño para el restaurante", () => {
    expect(authorName(makeMessage(), "Juan Pérez")).toBe("Juan Pérez");
    expect(authorName(makeMessage({ author: null, side: "PLATFORM" }), "Juan")).toBe("OrderNow");
    expect(authorName(makeMessage({ author: null, side: "RESTAURANT" }), "Juan Pérez")).toBe("Juan Pérez");
    expect(authorName(makeMessage({ author: null, side: "RESTAURANT" }), null)).toBe("El restaurante");
  });

  it("el autor ve 'Eliminaste este mensaje'; los demás, '<Nombre> eliminó este mensaje'", () => {
    expect(deletedMessageText(makeMine({ deletedAt: "2026-12-01T10:00:00Z" }), "Juan")).toBe("Eliminaste este mensaje");
    expect(deletedMessageText(makeMessage({ deletedAt: "2026-12-01T10:00:00Z" }), "Juan Pérez")).toBe("Juan Pérez eliminó este mensaje");
    const colleague = makeMessage({ side: "PLATFORM", author: { id: "a2", name: "Lucía" }, deletedAt: "2026-12-01T10:00:00Z" });
    expect(deletedMessageText(colleague, "Juan")).toBe("Lucía eliminó este mensaje");
  });
});

describe("isSeen y highestIncomingId", () => {
  it("visto cuando el id no supera el puntero del otro lado", () => {
    expect(isSeen(makeMine({ id: 10 }), 10)).toBe(true);
    expect(isSeen(makeMine({ id: 11 }), 10)).toBe(false);
  });

  it("el id más alto del restaurante, ignorando lo que escribió la plataforma", () => {
    const messages = [makeMessage({ id: 3 }), makeMine({ id: 9 }), makeMessage({ id: 7 })];
    expect(highestIncomingId(messages)).toBe(7);
    expect(highestIncomingId([makeMine({ id: 4 })])).toBe(0);
    expect(highestIncomingId([])).toBe(0);
  });
});
