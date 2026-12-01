"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { Picker } from "emoji-picker-element";
import es from "emoji-picker-element/i18n/es";

/**
 * Spanish emoji data (CLDR annotations), served from our own origin: emoji-picker-element would
 * otherwise fetch it from a CDN at run time. Source: `emoji-picker-element-data@1.9.0`,
 * `es/cldr/data.json` (Apache-2.0), copied to `public/emoji/`.
 */
export const EMOJI_DATA_URL = "/emoji/es-cldr.json";

const MAX_WIDTH_PX = 352; // 22rem
/** What the page padding (1.5rem a side) and the composer's own (0.75rem) leave on a phone: 4.5rem. */
const SIDE_ROOM_PX = 72;
const COLUMN_PX = 40;

/** Eight columns on a desktop, fewer when the panel is narrower: a cell does not shrink below its emoji. */
export const columnsFor = (viewportWidth: number): number => {
  const width = Math.min(MAX_WIDTH_PX, viewportWidth - SIDE_ROOM_PX);
  return Math.max(5, Math.min(8, Math.floor((width - 16) / COLUMN_PX)));
};

interface EmojiPickerProps {
  onPick: (emoji: string) => void;
}

/**
 * The emoji panel: the `emoji-picker-element` web component, created by hand so nothing of it runs on
 * the server. It is only ever imported lazily (React.lazy in the composer), so its code and its custom
 * element stay out of the main bundle until someone opens the panel.
 */
export default function EmojiPicker({ onPick }: EmojiPickerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<Picker | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const picker = new Picker({ dataSource: EMOJI_DATA_URL, locale: "es", i18n: es });
    // The picker's colours follow the app's tokens (light and dark come with them).
    const style = picker.style;
    style.setProperty("width", "min(22rem, calc(100vw - 4.5rem))");
    style.setProperty("height", "min(20rem, 50dvh)");
    const columns = columnsFor(window.innerWidth);
    style.setProperty("--num-columns", String(columns));
    if (columns < 8) {
      // The nine category icons must fit in a narrow panel too.
      style.setProperty("--category-emoji-size", "1rem");
      style.setProperty("--category-emoji-padding", "0.375rem");
    }
    style.setProperty("--background", "hsl(var(--popover))");
    style.setProperty("--border-color", "hsl(var(--border))");
    style.setProperty("--input-border-color", "hsl(var(--input))");
    style.setProperty("--input-font-color", "hsl(var(--foreground))");
    style.setProperty("--input-placeholder-color", "hsl(var(--muted-foreground))");
    style.setProperty("--category-font-color", "hsl(var(--muted-foreground))");
    style.setProperty("--indicator-color", "hsl(var(--primary))");
    style.setProperty("--outline-color", "hsl(var(--ring))");
    style.setProperty("--button-hover-background", "hsl(var(--accent))");
    style.setProperty("--button-active-background", "hsl(var(--muted))");

    const handleClick = (event: Event) => {
      const unicode = (event as CustomEvent<{ unicode?: string }>).detail?.unicode;
      if (unicode) onPickRef.current(unicode);
    };
    picker.addEventListener("emoji-click", handleClick);
    host.appendChild(picker);
    pickerRef.current = picker;

    return () => {
      picker.removeEventListener("emoji-click", handleClick);
      picker.remove();
      pickerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const picker = pickerRef.current;
    if (picker) picker.className = resolvedTheme === "dark" ? "dark" : "light";
  }, [resolvedTheme]);

  return <div ref={hostRef} />;
}
