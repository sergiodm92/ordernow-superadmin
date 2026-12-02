'use client';

import type { FormEvent, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Called on submit (Enter or the submit button). With react-hook-form: `form.handleSubmit(onValid)`. */
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  submitLabel?: string;
  cancelLabel?: string;
  /** Disables the buttons, shows a spinner in the submit one and ignores closing. */
  isSubmitting?: boolean;
  submitDisabled?: boolean;
  /** Skip the browser's own validation bubbles (the form validates with its own messages). */
  noValidate?: boolean;
  /** Optional element that opens the dialog (wrapped with DialogTrigger asChild). */
  trigger?: ReactNode;
  /** The form fields. */
  children: ReactNode;
  className?: string;
  /** Extra classes for the footer with the buttons (e.g. to pin it to the bottom of a long form on phones). */
  footerClassName?: string;
}

/** A dialog around a form: header, the fields, and a footer with Cancelar / submit. Width `sm:max-w-lg`. */
export const FormDialog = ({
  open,
  onOpenChange,
  title,
  description,
  onSubmit,
  submitLabel = 'Guardar',
  cancelLabel = 'Cancelar',
  isSubmitting = false,
  submitDisabled = false,
  noValidate = false,
  trigger,
  children,
  className,
  footerClassName,
}: FormDialogProps) => (
  <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
    {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
    <DialogContent
      className={cn('sm:max-w-lg', className)}
      // Without a description, opt out of Radix's aria-describedby (it would point to nothing)
      {...(description ? {} : { 'aria-describedby': undefined })}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <form noValidate={noValidate} onSubmit={onSubmit} className="space-y-4">
        {children}
        <DialogFooter className={footerClassName}>
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button type="submit" variant="brand" disabled={isSubmitting || submitDisabled}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {submitLabel}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
);
