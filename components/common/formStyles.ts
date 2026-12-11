/**
 * Text inputs, selects and textareas inside dialogs and forms: glass fill, a border that stays visible
 * on white (zinc-300; the old 50% zinc-200 vanished in light mode) and the same brand-orange focus the
 * `ui` Input, Textarea and Select trigger already carry (the three agree, so a dialog never mixes rings).
 */
export const FORM_INPUT_CLASS =
  "bg-white/50 dark:bg-white/[0.03] border-zinc-300 dark:border-zinc-700/50 focus-visible:border-brand focus-visible:ring-brand/40";

/** A form row with a title and its explanation on the left and a switch on the right. */
export const SWITCH_ROW_CLASS =
  "flex flex-row items-center justify-between gap-4 space-y-0 rounded-lg border border-zinc-200/60 p-4 dark:border-white/10";
