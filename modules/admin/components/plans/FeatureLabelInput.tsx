"use client";

import type { KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { PRICING_FEATURE_LABEL_MAX_LENGTH } from "../../utils/pricingFeatures";

/**
 * Enter runs `action` and goes nowhere else. The manage dialog has no `<form>` on purpose (see
 * `PricingFeaturesDialog`), so the key does not submit anything by itself: this is the only thing it does.
 */
const runOnEnter = (action: () => void) => (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
  event.preventDefault();
  event.stopPropagation();
  action();
};

/** One line of a catalog feature (Spanish or English): its small language label, the text box and its error. */
export function FeatureLabelInput({
  id,
  label,
  ariaLabel,
  value,
  error,
  placeholder,
  onChange,
  onEnter,
}: {
  id: string;
  label: string;
  /** The name a screen reader says: the visible label alone is the same in every row. */
  ariaLabel: string;
  value: string;
  error?: string;
  placeholder?: string;
  onChange: (value: string) => void;
  onEnter: () => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-zinc-500 dark:text-zinc-400">
        {label}
      </Label>
      <Input
        id={id}
        aria-label={ariaLabel}
        aria-invalid={error ? true : undefined}
        value={value}
        maxLength={PRICING_FEATURE_LABEL_MAX_LENGTH}
        placeholder={placeholder}
        className={FORM_INPUT_CLASS}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={runOnEnter(onEnter)}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
