import { describe, expect, it } from "vitest";
import { SUPPORT_CHAT_KEY, supportChatKeys } from "@/modules/support-chat/hooks/queryKeys";
import {
  NOTICE_ISSUE_MESSAGES,
  NOTICE_MAX_CODE_POINTS,
  NOTICE_MAX_LINE_BREAKS,
  checkNoticeDraft,
  cleanNoticeText,
  countLineBreaks,
  formatNoticeDate,
  isNoticeDirty,
  noticeEditedCaption,
  toNoticePayload,
} from "@/modules/support-chat/utils/notice";

describe("cleanNoticeText", () => {
  it("recorta los extremos y deja los saltos y tabs del medio", () => {
    expect(cleanNoticeText("  Hola\n\tmundo \n ")).toBe("Hola\n\tmundo");
  });

  it("\\r\\n y \\r sueltos pasan a \\n, como en el backend", () => {
    expect(cleanNoticeText("a\r\nb\rc")).toBe("a\nb\nc");
  });

  it("saca los caracteres de control (un NUL incluido) y los de dirección bidireccional", () => {
    expect(cleanNoticeText("a\u0000b\u0007c\u007Fd")).toBe("abcd");
    expect(cleanNoticeText("lun‮es⁦ ‏a‎")).toBe("lunes a");
  });

  it("un texto de puro espacio queda vacío", () => {
    expect(cleanNoticeText(" \n\t \r\n")).toBe("");
  });
});

describe("countLineBreaks", () => {
  it("cuenta los \\n", () => {
    expect(countLineBreaks("")).toBe(0);
    expect(countLineBreaks("una línea")).toBe(0);
    expect(countLineBreaks("a\nb\n\nc")).toBe(3);
  });
});

describe("checkNoticeDraft", () => {
  it("cuenta en puntos de código: un emoji es UNO, no dos unidades UTF-16", () => {
    const check = checkNoticeDraft({ text: "😀😀 ok", enabled: true });
    expect(check.codePoints).toBe(5);
    expect("😀😀 ok".length).toBe(7);
  });

  it("1000 emojis (2000 unidades UTF-16) entran; 1001 no", () => {
    expect(checkNoticeDraft({ text: "😀".repeat(NOTICE_MAX_CODE_POINTS), enabled: true }).issues).toEqual([]);
    expect(checkNoticeDraft({ text: "😀".repeat(NOTICE_MAX_CODE_POINTS + 1), enabled: true }).issues).toEqual(["tooLong"]);
  });

  it("el límite se mide sobre el texto ya limpio: el espacio de los extremos no cuenta", () => {
    const text = `  ${"a".repeat(NOTICE_MAX_CODE_POINTS)}\n`;
    const check = checkNoticeDraft({ text, enabled: true });
    expect(check.codePoints).toBe(NOTICE_MAX_CODE_POINTS);
    expect(check.issues).toEqual([]);
  });

  it("12 saltos de línea entran; 13 no", () => {
    expect(checkNoticeDraft({ text: "x\n".repeat(NOTICE_MAX_LINE_BREAKS) + "x", enabled: true })).toMatchObject({ lineBreaks: 12, issues: [] });
    expect(checkNoticeDraft({ text: "x\n".repeat(NOTICE_MAX_LINE_BREAKS + 1) + "x", enabled: true })).toMatchObject({
      lineBreaks: 13,
      issues: ["tooManyLines"],
    });
  });

  it("un \\r\\n cuenta como UN salto (el backend lo normaliza antes de contar)", () => {
    const text = "x\r\n".repeat(NOTICE_MAX_LINE_BREAKS) + "x";
    expect(checkNoticeDraft({ text, enabled: true })).toMatchObject({ lineBreaks: 12, issues: [] });
  });

  it("activado y vacío no se puede guardar; desactivado y vacío sí", () => {
    expect(checkNoticeDraft({ text: "  \n ", enabled: true }).issues).toEqual(["emptyWhileEnabled"]);
    expect(checkNoticeDraft({ text: "  \n ", enabled: false }).issues).toEqual([]);
  });

  it("un texto que se pasa de largo y de líneas dice las dos cosas, en el orden del backend", () => {
    const text = `${"a".repeat(NOTICE_MAX_CODE_POINTS)}${"\nb".repeat(NOTICE_MAX_LINE_BREAKS + 1)}`;
    expect(checkNoticeDraft({ text, enabled: true }).issues).toEqual(["tooLong", "tooManyLines"]);
  });

  it("devuelve el texto limpio (el que se envía y se muestra)", () => {
    expect(checkNoticeDraft({ text: "  hola\u0000 ", enabled: true }).text).toBe("hola");
  });

  it("los mensajes son los del backend", () => {
    expect(NOTICE_ISSUE_MESSAGES.tooLong).toBe("El aviso es demasiado largo: el máximo es de 1000 caracteres.");
    expect(NOTICE_ISSUE_MESSAGES.tooManyLines).toBe("El aviso tiene demasiadas líneas: el máximo es de 12 saltos de línea.");
    expect(NOTICE_ISSUE_MESSAGES.emptyWhileEnabled).toBe("Escribí el texto del aviso o desactivalo para que no se muestre.");
  });
});

describe("isNoticeDirty", () => {
  const saved = { text: "Atendemos de 9 a 18 h.", enabled: true };

  it("lo mismo que está guardado no es un cambio", () => {
    expect(isNoticeDirty({ ...saved }, saved)).toBe(false);
  });

  it("espacio en los extremos y \\r\\n no son un cambio: el backend los limpiaría igual", () => {
    expect(isNoticeDirty({ text: "  Atendemos de 9 a 18 h.\n", enabled: true }, saved)).toBe(false);
    expect(isNoticeDirty({ text: "a\r\nb", enabled: true }, { text: "a\nb", enabled: true })).toBe(false);
  });

  it("otro texto, o el interruptor, sí", () => {
    expect(isNoticeDirty({ text: "Atendemos de 9 a 19 h.", enabled: true }, saved)).toBe(true);
    expect(isNoticeDirty({ text: saved.text, enabled: false }, saved)).toBe(true);
  });
});

describe("toNoticePayload", () => {
  it("es exactamente { text, enabled }, con el texto limpio", () => {
    const payload = toNoticePayload({ text: " Hola\r\nmundo\u0000 ", enabled: false });
    expect(payload).toEqual({ text: "Hola\nmundo", enabled: false });
    expect(Object.keys(payload).sort()).toEqual(["enabled", "text"]);
  });
});

describe("noticeEditedCaption", () => {
  const updatedAt = "2026-12-01T15:30:00.000Z";

  it("dice cuándo (en la hora del que mira) y quién", () => {
    const caption = noticeEditedCaption({ updatedAt, updatedBy: { id: "u-1", name: "Ana Root" } });
    expect(caption).toMatch(/^Última edición: \d{1,2} (ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) \d{4}, \d{2}:\d{2} por Ana Root$/);
    // The clock is the local one, not UTC.
    const local = new Date(updatedAt);
    const hh = String(local.getHours()).padStart(2, "0");
    const mm = String(local.getMinutes()).padStart(2, "0");
    expect(caption).toContain(`${hh}:${mm} por`);
  });

  it("sin quien lo editó (el texto de fábrica, o una cuenta borrada) no hay leyenda", () => {
    expect(noticeEditedCaption({ updatedAt, updatedBy: null })).toBeNull();
  });

  it("una fecha ilegible tampoco inventa nada", () => {
    expect(formatNoticeDate("no es una fecha")).toBeNull();
    expect(noticeEditedCaption({ updatedAt: "no es una fecha", updatedBy: { id: "u-1", name: "Ana" } })).toBeNull();
  });
});

describe("la clave del aviso", () => {
  it("no cuelga de la clave que invalida cada evento del chat: un mensaje nuevo no vuelve a pedir el aviso", () => {
    expect(supportChatKeys.notice[0]).not.toBe(SUPPORT_CHAT_KEY[0]);
  });
});
