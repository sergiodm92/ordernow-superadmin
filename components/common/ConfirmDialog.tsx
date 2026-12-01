'use client';

import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button-variants';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** The operation is running: the dialog stays open, shows a spinner and ignores closing. */
  isLoading?: boolean;
  onConfirm: () => void;
  /** Red confirm button, for irreversible actions (delete...). */
  destructive?: boolean;
  /** Detail under the description (e.g. what will be lost). */
  children?: ReactNode;
  /**
   * Where focus goes when it closes. Radix sends it back to an AlertDialog.Trigger, which this component
   * has none of, so by default it falls to <body>: `preventDefault()` and focus something to override it.
   */
  onCloseAutoFocus?: (event: Event) => void;
}

/**
 * Confirmation before an action. It does NOT close itself on confirm: it stays open while `isLoading`
 * and whoever calls it closes it when the operation ends well (so a failure keeps it open for a retry).
 */
export const ConfirmDialog = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  isLoading = false,
  onConfirm,
  destructive = false,
  children,
  onCloseAutoFocus,
}: ConfirmDialogProps) => (
  <AlertDialog open={open} onOpenChange={(next) => !isLoading && onOpenChange(next)}>
    <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        {/* `anywhere`: a description that quotes user text (a long title with no spaces) must wrap, not stretch the dialog. */}
        <AlertDialogDescription className="[overflow-wrap:anywhere]">{description}</AlertDialogDescription>
      </AlertDialogHeader>
      {children}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isLoading}>{cancelLabel}</AlertDialogCancel>
        <AlertDialogAction
          disabled={isLoading}
          aria-busy={isLoading || undefined}
          className={destructive ? buttonVariants({ variant: 'destructive' }) : undefined}
          onClick={(event) => {
            // Radix closes the dialog on action click: keep it open until the caller decides.
            event.preventDefault();
            onConfirm();
          }}
        >
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
