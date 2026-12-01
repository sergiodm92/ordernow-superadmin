import { describe, expect, it } from "vitest";
import { presenceLabel } from "@/modules/support-chat/utils/presence";

const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).toISOString();
const NOW = new Date(2026, 11, 1, 15, 30);

describe("presenceLabel", () => {
  it("en línea gana sobre cualquier fecha", () => {
    expect(presenceLabel({ online: true, lastSeenAt: at(2026, 11, 1, 1, 1) }, NOW)).toBe("en línea");
    expect(presenceLabel({ online: true, lastSeenAt: null }, NOW)).toBe("en línea");
  });

  it("hoy", () => {
    expect(presenceLabel({ online: false, lastSeenAt: at(2026, 12, 1, 11, 43) }, NOW)).toBe("últ. vez hoy a las 11:43");
  });

  it("a la 01:05 cuando la hora es 1, y 'a las' en cualquier otra (también 13)", () => {
    expect(presenceLabel({ online: false, lastSeenAt: at(2026, 12, 1, 1, 5) }, NOW)).toBe("últ. vez hoy a la 01:05");
    expect(presenceLabel({ online: false, lastSeenAt: at(2026, 12, 1, 13, 5) }, NOW)).toBe("últ. vez hoy a las 13:05");
    expect(presenceLabel({ online: false, lastSeenAt: at(2026, 12, 1, 0, 5) }, NOW)).toBe("últ. vez hoy a las 00:05");
  });

  it("ayer", () => {
    expect(presenceLabel({ online: false, lastSeenAt: at(2026, 11, 30, 18, 20) }, NOW)).toBe("últ. vez ayer a las 18:20");
  });

  it("antes de ayer: la fecha completa", () => {
    expect(presenceLabel({ online: false, lastSeenAt: at(2026, 11, 28, 9, 5) }, NOW)).toBe("últ. vez el 28/11/2026 a las 09:05");
  });

  it("sin actividad registrada cuando nunca entró (o no hay datos)", () => {
    expect(presenceLabel({ online: false, lastSeenAt: null }, NOW)).toBe("sin actividad registrada");
    expect(presenceLabel(undefined, NOW)).toBe("sin actividad registrada");
  });
});
