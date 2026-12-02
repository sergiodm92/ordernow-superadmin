"use client";

import { useLayoutEffect, type RefObject } from "react";
import { FormField } from "@/components/common/FormField";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { NOTICE_ISSUE_MESSAGES, NOTICE_MAX_CODE_POINTS, type NoticeCheck } from "../utils/notice";

/** The tallest the auto-growing textarea gets before it scrolls (18 rem at the default font size). */
export const NOTICE_TEXTAREA_MAX_HEIGHT_PX = 288;

export const NOTICE_TEXT_ID = "support-notice-text";
const COUNTER_ID = "support-notice-counter";
const ERROR_ID = "support-notice-text-error";
const ENABLED_ID = "support-notice-enabled";
const ENABLED_HELP_ID = "support-notice-enabled-help";

// "Ejemplo:" so a dimmed placeholder is never read as the text that is saved.
const PLACEHOLDER = "Ejemplo: Atendemos de lunes a viernes de 9 a 18 h. Solemos responder en menos de 2 horas.";

interface NoticeEditorProps {
  text: string;
  enabled: boolean;
  /** The limits of the current draft. */
  check: NoticeCheck;
  /** The API's own refusal of the last save (a 400 naming `text`): shown until the next edit. */
  serverError: string | null;
  disabled: boolean;
  textareaRef: RefObject<HTMLTextAreaElement>;
  onTextChange: (text: string) => void;
  onEnabledChange: (enabled: boolean) => void;
}

/** The fields of the notice: a text box that grows with its content, its counters, and the switch that shows it. */
export function NoticeEditor({ text, enabled, check, serverError, disabled, textareaRef, onTextChange, onEnabledChange }: NoticeEditorProps) {
  // Grows with the text up to 18 rem, then scrolls.
  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, NOTICE_TEXTAREA_MAX_HEIGHT_PX)}px`;
    element.style.overflowY = element.scrollHeight > NOTICE_TEXTAREA_MAX_HEIGHT_PX ? "auto" : "hidden";
  }, [text, textareaRef]);

  const overLimit = check.issues.includes("tooLong");
  const error = serverError ?? (check.issues.map((issue) => NOTICE_ISSUE_MESSAGES[issue]).join(" ") || undefined);

  return (
    <>
      <FormField label="Texto del aviso" htmlFor={NOTICE_TEXT_ID} error={error} errorId={ERROR_ID}>
        <textarea
          ref={textareaRef}
          id={NOTICE_TEXT_ID}
          value={text}
          rows={5}
          // readOnly, not disabled: the box keeps the focus while the save is in flight and after it fails.
          readOnly={disabled}
          placeholder={PLACEHOLDER}
          onChange={(event) => onTextChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${COUNTER_ID} ${ERROR_ID}` : COUNTER_ID}
          className="block min-h-[8rem] w-full resize-none rounded-xl border border-zinc-300 bg-white/80 px-3 py-2 text-sm text-zinc-900 [overflow-wrap:anywhere] placeholder:text-zinc-500
            focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 read-only:opacity-70
            dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:text-white dark:placeholder:text-zinc-400"
        />
        <p
          id={COUNTER_ID}
          className={cn("text-right text-xs", overLimit ? "font-semibold text-red-600 dark:text-red-400" : "text-zinc-500 dark:text-zinc-400")}
        >
          {check.codePoints} / {NOTICE_MAX_CODE_POINTS}
        </p>
      </FormField>

      <div className="flex items-start justify-between gap-4 rounded-xl border border-zinc-200 p-3 dark:border-white/10">
        <div className="min-w-0 space-y-0.5">
          <Label htmlFor={ENABLED_ID} className="text-sm font-medium">
            Mostrar a los restaurantes
          </Label>
          <p id={ENABLED_HELP_ID} className="text-xs text-zinc-600 dark:text-zinc-400">
            Si lo desactivás, el texto queda guardado pero los restaurantes no ven nada.
          </p>
        </div>
        <Switch
          id={ENABLED_ID}
          checked={enabled}
          disabled={disabled}
          onCheckedChange={onEnabledChange}
          aria-describedby={ENABLED_HELP_ID}
          className="mt-0.5"
        />
      </div>
    </>
  );
}
