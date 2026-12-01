"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { ErrorState } from "@/components/common/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import { useDeleteMessage, useEditMessage, useMarkRead, useSendMessage } from "../hooks/useSupportMutations";
import { useSupportThreadTopic } from "../hooks/useSupportRealtime";
import { useAdminThread } from "../hooks/useSupportQueries";
import { useOpenThreadStore } from "../store/openThread";
import type { SupportMessage } from "../types/supportChat";
import { supportChatErrorMessage } from "../utils/errors";
import { Composer, type EditingTarget } from "./Composer";
import { MessageList } from "./MessageList";
import { BackToInbox, ThreadHeader } from "./ThreadHeader";

interface ThreadPaneProps {
  establishmentId: number;
}

/** The conversation with one restaurant. The screen keys it by id: another restaurant is a fresh pane. */
export function ThreadPane({ establishmentId }: ThreadPaneProps) {
  const thread = useAdminThread(establishmentId);
  const send = useSendMessage(establishmentId);
  const edit = useEditMessage(establishmentId);
  const remove = useDeleteMessage(establishmentId);
  const setOpenThread = useOpenThreadStore((state) => state.setOpen);

  const [editing, setEditing] = useState<EditingTarget | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [nearBottom, setNearBottom] = useState(true);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useSupportThreadTopic(establishmentId);

  // The toast watcher stays quiet about the conversation the admin is looking at.
  useEffect(() => {
    setOpenThread(establishmentId);
    return () => setOpenThread(null);
  }, [establishmentId, setOpenThread]);

  const view = thread.data;
  const loadOlderMessages = thread.loadOlder;
  useMarkRead({
    establishmentId,
    messages: view?.messages ?? [],
    readUpTo: view?.meta.readUpTo ?? 0,
    dataEstablishmentId: view?.meta.establishment.id,
    nearBottom,
  });

  const submit = useCallback(
    async (text: string, target: EditingTarget | null): Promise<boolean> => {
      setActionError(null);
      try {
        if (target) await edit.mutateAsync({ messageId: target.messageId, body: text });
        else await send.mutateAsync(text);
        return true;
      } catch (error) {
        setActionError(supportChatErrorMessage(error, target ? "No se pudo guardar el cambio." : "No se pudo enviar el mensaje."));
        return false;
      }
    },
    [edit, send]
  );

  const handleDelete = useCallback(
    async (message: SupportMessage) => {
      setActionError(null);
      setDeletingId(message.id);
      try {
        await remove.mutateAsync(message.id);
        // Deleting the message that is in the composer ends its edit.
        setEditing((current) => (current?.messageId === message.id ? null : current));
      } catch (error) {
        setActionError(supportChatErrorMessage(error, "No se pudo eliminar el mensaje."));
      } finally {
        setDeletingId(null);
      }
    },
    [remove]
  );

  /** Rejects when the read fails, so the list does not wait for messages that never come. */
  const loadOlder = useCallback(async () => {
    try {
      await loadOlderMessages();
    } catch (error) {
      setActionError(supportChatErrorMessage(error, "No se pudieron cargar los mensajes anteriores."));
      throw error;
    }
  }, [loadOlderMessages]);

  const startEdit = useCallback((message: SupportMessage) => {
    setActionError(null);
    setEditing({ messageId: message.id, body: message.body ?? "" });
  }, []);

  const cancelEdit = useCallback(() => setEditing(null), []);
  const clearError = useCallback(() => setActionError(null), []);

  if (!view) {
    if (thread.isPending) {
      return (
        <div className="flex min-h-0 flex-1 flex-col" data-testid="thread-skeleton">
          <BackToInbox />
          <div className="flex items-center gap-3 border-b border-zinc-200/60 px-4 py-3 dark:border-white/[0.06]" aria-hidden="true">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <div className="flex-1 space-y-3 p-5" aria-hidden="true">
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="ml-auto h-10 w-1/2" />
            <Skeleton className="h-10 w-3/5" />
          </div>
        </div>
      );
    }

    // Only when there is nothing to show: a poll that fails while the thread is on screen keeps the thread.
    const notFound = getApiErrorStatus(thread.error) === 404;
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <BackToInbox />
        <ErrorState
          message={notFound ? "No se encontró ese restaurante." : "No se pudo cargar la conversación."}
          onRetry={notFound ? undefined : () => thread.refetch()}
          className="flex-1"
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BackToInbox />
      <ThreadHeader thread={view.meta} />
      <MessageList
        messages={view.messages}
        ownerName={view.meta.owner?.name ?? null}
        otherReadUpTo={view.meta.otherReadUpTo}
        hasOlder={view.hasMore}
        loadingOlder={thread.loadingOlder}
        onLoadOlder={loadOlder}
        editingMessageId={editing?.messageId ?? null}
        deletingMessageId={deletingId}
        onEdit={startEdit}
        onDelete={handleDelete}
        onNearBottomChange={setNearBottom}
      />
      {actionError && (
        <div
          role="alert"
          className="mx-3 mb-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      )}
      <Composer editing={editing} onSubmit={submit} onCancelEdit={cancelEdit} onTyping={clearError} />
    </div>
  );
}
