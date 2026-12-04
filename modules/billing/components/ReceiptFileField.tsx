"use client";

import { type ChangeEvent } from "react";
import { FormField } from "@/components/common/FormField";
import { Input } from "@/components/ui/input";
import { FORM_INPUT_CLASS } from "./formClasses";
import { RECEIPT_ACCEPT, RECEIPT_HELP, formatFileSize, validateReceiptFile } from "../utils/receiptFile";

interface ReceiptFileFieldProps {
  id: string;
  label: string;
  /** The file picked, only when it passed the check. */
  file: File | null;
  /** Why the last pick was refused. */
  error?: string;
  /** Called on every pick: the file when it is fine (with no error), null with the reason when it is not. */
  onSelect: (file: File | null, error?: string) => void;
  disabled?: boolean;
}

/** The file input of a receipt: it checks size and type as soon as a file is picked, before anything is sent. */
export const ReceiptFileField = ({ id, label, file, error, onSelect, disabled }: ReceiptFileFieldProps) => {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null;
    if (!picked) {
      onSelect(null);
      return;
    }
    const problem = validateReceiptFile(picked);
    if (problem) {
      // Clear the input too: the browser would keep showing the refused file's name.
      event.target.value = "";
      onSelect(null, problem);
    } else onSelect(picked);
  };

  const helpId = `${id}-help`;
  const errorId = `${id}-error`;

  return (
    <FormField label={label} htmlFor={id} error={error} errorId={errorId}>
      <Input
        id={id}
        type="file"
        accept={RECEIPT_ACCEPT}
        disabled={disabled}
        onChange={handleChange}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${helpId} ${errorId}` : helpId}
        className={FORM_INPUT_CLASS}
      />
      <p id={helpId} className="text-xs text-zinc-500 dark:text-zinc-400">
        {file ? `${file.name} (${formatFileSize(file.size)})` : RECEIPT_HELP}
      </p>
    </FormField>
  );
};
