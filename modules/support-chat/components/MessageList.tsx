"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, MessageSquarePlus } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import type { SupportMessage } from "../types/supportChat";
import { useToday } from "../hooks/useToday";
import { buildTimeline } from "../utils/messageRuns";
import { MessageBubble } from "./MessageBubble";

/** Closer than this to the end of the list counts as "at the bottom": it follows new messages. */
export const NEAR_BOTTOM_PX = 80;

interface MessageListProps {
  /** Oldest first. */
  messages: SupportMessage[];
  ownerName: string | null;
  otherReadUpTo: number;
  hasOlder: boolean;
  loadingOlder: boolean;
  /** Rejects when the read fails (the caller shows the failure). */
  onLoadOlder: () => Promise<void>;
  editingMessageId: number | null;
  deletingMessageId: number | null;
  onEdit: (message: SupportMessage) => void;
  /** Resolves when the deletion finished, whatever its outcome (the caller shows a failure itself). */
  onDelete: (message: SupportMessage) => Promise<void>;
  /** The list is (or stopped being) within 80 px of its end: marking as read depends on it. */
  onNearBottomChange: (nearBottom: boolean) => void;
}

const distanceToBottom = (element: HTMLElement): number => element.scrollHeight - element.scrollTop - element.clientHeight;

/**
 * The thread: day separators, runs, "Ver mensajes anteriores" (the scroll position stays where it was),
 * and a list that follows the end only while the admin is at the end. If they scrolled up, a new message
 * from the restaurant shows a "Mensajes nuevos" pill instead of yanking them down.
 */
export function MessageList({
  messages,
  ownerName,
  otherReadUpTo,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  editingMessageId,
  deletingMessageId,
  onEdit,
  onDelete,
  onNearBottomChange,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const previousLastIdRef = useRef<number | null>(null);
  // Where the list was before its content last changed: loading older messages restores the place from it.
  const placeRef = useRef({ height: 0, top: 0 });
  const previousFirstIdRef = useRef<number | null>(null);
  const [showNewPill, setShowNewPill] = useState(false);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  // The separators say "Hoy" / "Ayer": they are worded again when the day changes under an open tab.
  const today = useToday();
  const timeline = useMemo(() => buildTimeline(messages), [messages, today]);

  const setNearBottom = useCallback(
    (near: boolean) => {
      if (nearBottomRef.current === near) return;
      nearBottomRef.current = near;
      onNearBottomChange(near);
    },
    [onNearBottomChange]
  );

  const scrollToBottom = useCallback((smooth = false) => {
    const element = scrollRef.current;
    if (!element) return;
    if (smooth && typeof element.scrollTo === "function") element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
    else element.scrollTop = element.scrollHeight;
  }, []);

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) return;
    placeRef.current = { height: element.scrollHeight, top: element.scrollTop };
    const near = distanceToBottom(element) <= NEAR_BOTTOM_PX;
    setNearBottom(near);
    if (near) setShowNewPill(false);
  };

  // New content: keep the place when older messages were put on top, follow the end when we were at the end.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    const last = messages.at(-1);
    const first = messages[0]?.id ?? null;
    const previousFirst = previousFirstIdRef.current;
    const previousLastId = previousLastIdRef.current;
    previousFirstIdRef.current = first;
    previousLastIdRef.current = last?.id ?? null;

    const remember = () => {
      placeRef.current = { height: element.scrollHeight, top: element.scrollTop };
    };

    // The first message is older than before: that is "Ver mensajes anteriores" landing. Nothing else moves it.
    if (previousFirst !== null && first !== null && first < previousFirst) {
      element.scrollTop = element.scrollHeight - placeRef.current.height + placeRef.current.top;
      remember();
      return;
    }

    if (last) {
      if (previousLastId === null) {
        // First time this thread shows messages: open at the end.
        scrollToBottom();
        setNearBottom(true);
      } else if (last.id !== previousLastId) {
        if (nearBottomRef.current || last.mine) {
          scrollToBottom();
          setNearBottom(true);
        } else {
          setShowNewPill(true);
        }
      }
    }
    remember();
  }, [messages, scrollToBottom, setNearBottom]);

  // The list's own height changes (the composer grows, the window resizes): stay at the end if we were there.
  useEffect(() => {
    const content = contentRef.current;
    const scroller = scrollRef.current;
    if (!content || !scroller || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (nearBottomRef.current) scrollToBottom();
    });
    observer.observe(content);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scrollToBottom]);

  const jumpToNew = () => {
    scrollToBottom(true);
    setShowNewPill(false);
    setNearBottom(true);
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Mensajes"
        tabIndex={0}
        onScroll={handleScroll}
        className="h-full overflow-y-auto bg-zinc-50/80 px-3 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:bg-white/[0.02] sm:px-5"
      >
        <div ref={contentRef}>
          {hasOlder && (
            <div className="mb-3 flex justify-center">
              <Button type="button" variant="outline" size="sm" onClick={() => onLoadOlder().catch(() => undefined)} disabled={loadingOlder}>
                {loadingOlder ? "Cargando…" : "Ver mensajes anteriores"}
              </Button>
            </div>
          )}

          {messages.length === 0 && (
            <EmptyState
              icon={MessageSquarePlus}
              title="Todavía no hablaste con este restaurante"
              message="Escribile el primer mensaje: lo va a ver en su panel, en «Chat con OrderNow»."
            />
          )}

          {timeline.map((entry) =>
            entry.kind === "day" ? (
              <div key={`day-${entry.key}`} className="my-4 flex justify-center first:mt-0">
                <span className="rounded-full bg-zinc-200/70 px-3 py-1 text-[11px] font-medium text-zinc-600 dark:bg-white/10 dark:text-zinc-300">
                  {entry.label}
                </span>
              </div>
            ) : (
              <MessageBubble
                key={entry.message.id}
                message={entry.message}
                startsRun={entry.startsRun}
                ownerName={ownerName}
                otherReadUpTo={otherReadUpTo}
                isEditing={editingMessageId === entry.message.id}
                confirmingDelete={confirmingId === entry.message.id}
                deleting={deletingMessageId === entry.message.id}
                onEdit={onEdit}
                onAskDelete={(message) => setConfirmingId(message.id)}
                onConfirmDelete={async (message) => {
                  await onDelete(message);
                  setConfirmingId(null);
                }}
                onCancelDelete={() => setConfirmingId(null)}
              />
            )
          )}
        </div>
      </div>

      {showNewPill && (
        <button
          type="button"
          onClick={jumpToNew}
          className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg
            transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2
            dark:bg-white dark:text-zinc-900"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          Mensajes nuevos
        </button>
      )}
    </div>
  );
}
