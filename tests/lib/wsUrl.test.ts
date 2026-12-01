import { afterEach, describe, expect, it, vi } from "vitest";
import { getWsUrl } from "@/lib/wsUrl";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getWsUrl", () => {
  it("el gateway vive en /ws, FUERA del prefijo /api/v1", () => {
    vi.stubEnv("NEXT_PUBLIC_WS_URL", "");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:9091/api/v1");
    expect(getWsUrl()).toBe("http://localhost:9091/ws");
  });

  it("tolera una barra final y otra versión de la API", () => {
    vi.stubEnv("NEXT_PUBLIC_WS_URL", "");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.ordernow.test/api/v2/");
    expect(getWsUrl()).toBe("https://api.ordernow.test/ws");
  });

  it("NEXT_PUBLIC_WS_URL pisa la derivación", () => {
    vi.stubEnv("NEXT_PUBLIC_WS_URL", "https://socket.ordernow.test/ws");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:9091/api/v1");
    expect(getWsUrl()).toBe("https://socket.ordernow.test/ws");
  });
});
