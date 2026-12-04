"use client";

import { FormField } from "@/components/common/FormField";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { GRANT_REASON_MAX_LENGTH } from "../validations/grantValidation";
import { FORM_INPUT_CLASS } from "./formClasses";

interface ReasonFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  /** What the reader of the reason needs to know (e.g. that the restaurant's administrators see it). */
  hint?: string;
  disabled?: boolean;
  rows?: number;
}

/** A required free text of up to 255 characters, with a counter: the reason of a grant, a revocation or a void. */
export const ReasonField = ({ id, label, value, onChange, error, placeholder, hint, disabled, rows = 3 }: ReasonFieldProps) => {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  return (
    <FormField label={label} htmlFor={id} error={error} errorId={errorId}>
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={GRANT_REASON_MAX_LENGTH}
        rows={rows}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined}
        className={FORM_INPUT_CLASS}
      />
      <div className="flex items-start justify-between gap-3">
        {hint ? (
          <p id={hintId} className="text-xs text-zinc-600 dark:text-zinc-400">
            {hint}
          </p>
        ) : (
          <span />
        )}
        <p
          className={cn(
            "shrink-0 text-xs",
            value.length >= GRANT_REASON_MAX_LENGTH ? "text-red-600 dark:text-red-400" : "text-zinc-500 dark:text-zinc-400"
          )}
        >
          {value.length}/{GRANT_REASON_MAX_LENGTH}
        </p>
      </div>
    </FormField>
  );
};
