"use client";

import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Check, Loader2, Pencil, SendHorizontal, Smile, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  COUNTER_VISIBLE_FROM,
  SUPPORT_MESSAGE_MAX_CODE_POINTS,
  clampToCodePoints,
  countCodePoints,
} from "../utils/codePoints";

// The panel and its data load only when someone opens it: they are not in the main bundle.
const EmojiPicker = lazy(() => import("./EmojiPicker"));

/** The tallest the auto-growing textarea gets before it scrolls. */
export const COMPOSER_MAX_HEIGHT_PX = 160;

export interface EditingTarget {
  messageId: number;
  body: string;
}

interface ComposerProps {
  /** The message whose text is in the composer; null when writing a new one. */
  editing: EditingTarget | null;
  /** Sends the text, or saves the edit when `editing` is set. Resolves true when it worked (the caller shows the failure). */
  onSubmit: (text: string, editing: EditingTarget | null) => Promise<boolean>;
  onCancelEdit: () => void;
  /** The failure of the last attempt: it is cleared as soon as the admin types. */
  onTyping: () => void;
}

/** Enter sends on devices with a precise pointer (a mouse); on touch screens it is a line break. */
const hasFinePointer = (): boolean => typeof window.matchMedia !== "function" || window.matchMedia("(pointer: fine)").matches;

/** The text box of the thread: auto-growing, emoji panel, send / save, and the edit mode of a message. */
export function Composer({ editing, onSubmit, onCancelEdit, onTyping }: ComposerProps) {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const emojiAreaRef = useRef<HTMLDivElement>(null);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  const textRef = useRef(text);
  textRef.current = text;
  // What was being written before an edit started: it comes back when the edit ends.
  const draftRef = useRef("");
  const editingIdRef = useRef<number | null>(null);

  useEffect(() => {
    const id = editing?.messageId ?? null;
    const previous = editingIdRef.current;
    editingIdRef.current = id;
    if (id === previous) return;

    if (editing && previous === null) {
      draftRef.current = textRef.current;
      setText(editing.body);
      textareaRef.current?.focus();
    } else if (editing) {
      setText(editing.body);
      textareaRef.current?.focus();
    } else {
      setText(draftRef.current);
      draftRef.current = "";
    }
  }, [editing]);

  // Auto-grow up to 160 px, then scroll.
  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, COMPOSER_MAX_HEIGHT_PX)}px`;
    element.style.overflowY = element.scrollHeight > COMPOSER_MAX_HEIGHT_PX ? "auto" : "hidden";
  }, [text]);

  /** Closes the emoji panel. From the keyboard focus goes back to its button (it would fall to the page otherwise). */
  const closeEmoji = useCallback((returnFocus: boolean) => {
    setEmojiOpen(false);
    if (returnFocus) emojiButtonRef.current?.focus();
  }, []);

  // The emoji panel closes on a click outside it (the click's own target keeps the focus) and on Escape
  // (the form handles Escape from inside it).
  useEffect(() => {
    if (!emojiOpen) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!emojiAreaRef.current?.contains(event.target as Node)) closeEmoji(false);
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) closeEmoji(true);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [emojiOpen, closeEmoji]);

  const trimmed = text.trim();
  const count = countCodePoints(text);
  const canSubmit = !submitting && (editing !== null || trimmed.length > 0);

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    if (editing && trimmed === editing.body.trim()) {
      // Nothing changed: leaving the edit is all there is to do.
      onCancelEdit();
      return;
    }
    // The box is emptied BEFORE the request: whatever is typed while it is in flight is a new draft, not something to wipe.
    const sent = text;
    setText("");
    textRef.current = "";
    setSubmitting(true);
    const ok = await onSubmit(sent, editing);
    setSubmitting(false);
    if (!ok) {
      // Back for a retry, unless something newer was typed meanwhile.
      if (textRef.current === "") setText(sent);
      return;
    }
    if (editing) {
      // What was typed while the edit was being saved takes the place of the draft that comes back.
      if (textRef.current !== "") draftRef.current = textRef.current;
      onCancelEdit();
    }
    textareaRef.current?.focus();
  }, [canSubmit, editing, trimmed, onCancelEdit, onSubmit, text]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit();
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    // A key that confirms an IME composition (accents, CJK) is not a send.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (!hasFinePointer()) return;
    event.preventDefault();
    void submit();
  };

  // Escape closes the emoji panel first, then cancels an edit.
  const handleFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Escape") return;
    if (emojiOpen) {
      event.preventDefault();
      closeEmoji(true);
    } else if (editing) {
      event.preventDefault();
      onCancelEdit();
    }
  };

  const insertEmoji = (emoji: string) => {
    const element = textareaRef.current;
    const start = element?.selectionStart ?? text.length;
    const end = element?.selectionEnd ?? text.length;
    const next = clampToCodePoints(text.slice(0, start) + emoji + text.slice(end));
    const caret = Math.min(start + emoji.length, next.length);
    setText(next);
    onTyping();
    requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      if (hasFinePointer()) target.focus();
      target.setSelectionRange(caret, caret);
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={handleFormKeyDown}
      className="border-t border-zinc-200/60 bg-white/60 p-3 dark:border-white/[0.06] dark:bg-white/[0.02]"
    >
      {editing && (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-brand-subtle px-3 py-1.5 text-xs font-medium text-brand-dark dark:bg-brand/10 dark:text-brand-lighter">
          <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="flex-1">Editando el mensaje</span>
          <button
            type="button"
            aria-label="Cancelar edición"
            onClick={onCancelEdit}
            className="rounded-md p-0.5 hover:bg-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex items-end gap-2">
        <div ref={emojiAreaRef} className="relative">
          <Button
            ref={emojiButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Insertar emoji"
            aria-haspopup="dialog"
            aria-expanded={emojiOpen}
            onClick={() => setEmojiOpen((open) => !open)}
            className="h-10 w-10 text-zinc-500 dark:text-zinc-400"
          >
            <Smile className="h-5 w-5" aria-hidden="true" />
          </Button>
          {emojiOpen && (
            <div
              role="dialog"
              aria-label="Selector de emojis"
              className="absolute bottom-full left-0 z-30 mb-2 overflow-hidden rounded-xl border border-zinc-200 bg-popover shadow-xl dark:border-white/10"
            >
              <Suspense fallback={<Skeleton className="h-[min(20rem,50dvh)] w-[min(22rem,calc(100vw-4.5rem))] rounded-none" />}>
                <EmojiPicker onPick={insertEmoji} />
              </Suspense>
            </div>
          )}
        </div>

        <textarea
          ref={textareaRef}
          value={text}
          rows={1}
          aria-label="Escribí un mensaje"
          placeholder="Escribí un mensaje"
          onChange={(event) => {
            setText(clampToCodePoints(event.target.value));
            onTyping();
          }}
          onKeyDown={handleTextareaKeyDown}
          className="min-h-[2.5rem] flex-1 resize-none rounded-xl border border-zinc-300 bg-white/80 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-500
            focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40
            dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:text-white dark:placeholder:text-zinc-400"
        />

        <Button
          type="submit"
          variant="brand"
          size="icon"
          disabled={!canSubmit}
          aria-label={editing ? "Guardar cambios" : "Enviar mensaje"}
          className="h-10 w-10 shrink-0 rounded-xl"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : editing ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <SendHorizontal className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </div>

      {count >= COUNTER_VISIBLE_FROM && (
        <p
          aria-live="polite"
          className={cn(
            "mt-1.5 text-right text-[11px]",
            count >= SUPPORT_MESSAGE_MAX_CODE_POINTS ? "font-semibold text-red-600 dark:text-red-400" : "text-zinc-500 dark:text-zinc-400"
          )}
        >
          {count}/{SUPPORT_MESSAGE_MAX_CODE_POINTS}
        </p>
      )}
    </form>
  );
}
