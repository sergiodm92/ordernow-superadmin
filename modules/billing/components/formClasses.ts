import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { cn } from "@/lib/utils";

/** A native `<select>` in a form: same look as the inputs, keyboard and screen reader behaviour for free. */
export const SELECT_CLASS = cn(
  "h-10 w-full rounded-md border px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:[color-scheme:dark]",
  FORM_INPUT_CLASS
);

/** `<input type="date">` in a form: the dark color scheme keeps the browser's calendar icon visible. */
export const DATE_INPUT_CLASS = cn(FORM_INPUT_CLASS, "dark:[color-scheme:dark]");

export { FORM_INPUT_CLASS };
