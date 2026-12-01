"use client";

import { useEffect, useRef } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SupportMessage } from "../types/supportChat";
import { timeLabel } from "../utils/dates";
import { authorName, deletedMessageText, isSeen } from "../utils/messageRuns";

interface MessageBubbleProps {
  message: SupportMessage;
  startsRun: boolean;
  /** The restaurant owner's name: it labels the restaurant's messages and their deletion. */
  ownerName: string | null;
  /** The highest message id the restaurant has seen. */
  otherReadUpTo: number;
  /** This message is the one in the composer right now. */
  isEditing: boolean;
  confirmingDelete: boolean;
  deleting: boolean;
  onEdit: (message: SupportMessage) => void;
  onAskDelete: (message: SupportMessage) => void;
  onConfirmDelete: (message: SupportMessage) => void | Promise<void>;
  onCancelDelete: () => void;
}

// Hidden until the bubble is hovered or focused; on touch screens (no hover) always there.
const ACTION_CLASS =
  "inline-flex h-6 w-6 items-center justify-center rounded-md text-zinc-500 transition-opacity hover:bg-zinc-900/10 hover:text-zinc-900 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white " +
  "opacity-0 group-hover/bubble:opacity-100 group-focus-within/bubble:opacity-100 [@media(hover:none)]:opacity-100";

/**
 * One message of the thread. Mine on the right, the other side's on the left; plain text only (React
 * escapes it, `whitespace-pre-wrap` keeps the line breaks, nothing is linkified or parsed).
 */
export function MessageBubble({
  message,
  startsRun,
  ownerName,
  otherReadUpTo,
  isEditing,
  confirmingDelete,
  deleting,
  onEdit,
  onAskDelete,
  onConfirmDelete,
  onCancelDelete,
}: MessageBubbleProps) {
  const deleted = message.deletedAt !== null;
  const { mine } = message;
  const seen = isSeen(message, otherReadUpTo);
  const time = timeLabel(message.createdAt);

  // The confirmation replaces the trash button: when it is cancelled, focus goes back to it (not to the page).
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const wasConfirmingRef = useRef(false);
  useEffect(() => {
    if (wasConfirmingRef.current && !confirmingDelete) deleteButtonRef.current?.focus();
    wasConfirmingRef.current = confirmingDelete;
  }, [confirmingDelete]);

  return (
    <div
      data-message-id={message.id}
      className={cn("flex flex-col", mine ? "items-end" : "items-start", startsRun ? "mt-4 first:mt-0" : "mt-0.5")}
    >
      {startsRun && !mine && (
        <span className="mb-1 max-w-full truncate px-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          {authorName(message, ownerName)}
        </span>
      )}

      <div
        className={cn(
          "group/bubble min-w-0 max-w-[88%] rounded-2xl px-3 py-2 text-sm sm:max-w-[72%]",
          mine ? "rounded-br-md" : "rounded-bl-md",
          deleted
            ? "bg-zinc-100 text-zinc-500 dark:bg-white/[0.04] dark:text-zinc-400"
            : mine
              ? "bg-brand-muted text-zinc-900 dark:bg-brand/25 dark:text-white"
              : "border border-zinc-200/80 bg-white text-zinc-900 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-100",
          isEditing && "ring-2 ring-brand"
        )}
      >
        {deleted ? (
          <p className="italic">{deletedMessageText(message, ownerName)}</p>
        ) : (
          message.body && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.body}</p>
        )}

        {confirmingDelete ? (
          <div role="group" aria-label="Confirmar eliminación" className="mt-2 flex flex-wrap items-center justify-end gap-2">
            <span className="text-xs font-medium">¿Eliminar para todos?</span>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={deleting}
              onClick={() => onConfirmDelete(message)}
            >
              {deleting ? "Eliminando…" : "Eliminar"}
            </Button>
            {/* The safe answer holds the focus, so Enter right after the trash button does not delete. */}
            <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" disabled={deleting} onClick={onCancelDelete} autoFocus>
              Cancelar
            </Button>
          </div>
        ) : (
          <div
            className={cn(
              "mt-1 flex items-center justify-end gap-1.5 text-[11px]",
              deleted ? "text-zinc-500 dark:text-zinc-400" : "text-zinc-600 dark:text-zinc-400"
            )}
          >
            {!deleted && message.editedAt && <span>Editado</span>}
            <time dateTime={message.createdAt}>{time}</time>
            {mine && !deleted && (
              <span
                role="img"
                aria-label={seen ? "Visto" : "Enviado"}
                title={seen ? "Visto" : "Enviado"}
                className={cn("font-semibold", seen && "text-brand-dark dark:text-brand-lighter")}
              >
                {seen ? "✓✓" : "✓"}
              </span>
            )}
            {!deleted && message.canEdit && (
              <button type="button" aria-label="Editar mensaje" title="Editar" className={ACTION_CLASS} onClick={() => onEdit(message)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {!deleted && message.canDelete && (
              <button
                ref={deleteButtonRef}
                type="button"
                aria-label="Eliminar mensaje"
                title="Eliminar"
                className={ACTION_CLASS}
                onClick={() => onAskDelete(message)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
