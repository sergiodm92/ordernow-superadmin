import { describe, expect, it, vi } from "vitest";

// The picker is a web component: only its pure column arithmetic is tested here.
vi.mock("emoji-picker-element", () => ({ Picker: class {} }));
vi.mock("emoji-picker-element/i18n/es", () => ({ default: {} }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light" }) }));

import { columnsFor } from "@/modules/support-chat/components/EmojiPicker";

describe("columnsFor", () => {
  it("ocho columnas en un escritorio", () => {
    expect(columnsFor(1280)).toBe(8);
    expect(columnsFor(768)).toBe(8);
  });

  it("menos columnas cuando el panel es más angosto, para que ninguna quede cortada", () => {
    expect(columnsFor(360)).toBe(6);
    expect(columnsFor(390)).toBe(7);
  });

  it("nunca menos de cinco, ni en una pantalla diminuta", () => {
    expect(columnsFor(280)).toBe(5);
  });
});
