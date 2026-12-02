"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Pin } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ErrorState } from "@/components/common/ErrorState";
import { FormDialog } from "@/components/common/FormDialog";
import { StatusPill } from "@/components/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useUpdateSupportNotice } from "../hooks/useSupportMutations";
import { useSupportNotice } from "../hooks/useSupportQueries";
import { supportChatErrorMessage, getFieldError } from "../utils/errors";
import { checkNoticeDraft, isNoticeDirty, noticeEditedCaption, toNoticePayload, type NoticeDraft } from "../utils/notice";
import { NoticeEditor } from "./NoticeEditor";
import { NoticePreview } from "./NoticePreview";

const DESCRIPTION =
  "Lo ven todos los restaurantes fijo arriba de su chat con OrderNow. Escribí el horario de atención, cuánto tardás en responder o un consejo.";

/** What the dialog shows while the notice is read: the shape of the form, so nothing jumps when it arrives. */
function NoticeSkeleton() {
  return (
    <div role="status" aria-label="Cargando el aviso" className="space-y-4">
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
    </div>
  );
}

/**
 * "Aviso para restaurantes": the button for the page header (with whether the notice is on) and the dialog that
 * edits the card every restaurant owner sees pinned over their chat with OrderNow. The form edits a draft
 * that exists only once something is typed: until then it follows what is stored, so a refresh never hides it.
 */
export function SupportNoticeDialog() {
  const notice = useSupportNotice();
  const save = useUpdateSupportNotice();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<NoticeDraft | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Where focus goes when the discard confirmation closes (Radix would drop it on <body>: it has no trigger).
  const focusAfterConfirm = useRef<HTMLElement | null>(null);

  const saved = notice.data;
  const current: NoticeDraft | null = draft ?? (saved ? { text: saved.text, enabled: saved.enabled } : null);
  const check = current ? checkNoticeDraft(current) : null;
  const dirty = Boolean(saved && draft && isNoticeDirty(draft, saved));
  const canSave = Boolean(saved && check && check.issues.length === 0 && dirty && !save.isPending);

  // Someone else may have saved since this page loaded: read it again every time the dialog opens (not while one is in flight).
  const { refetch } = notice;
  useEffect(() => {
    if (open) void refetch({ cancelRefetch: false });
  }, [open, refetch]);

  const close = () => {
    setOpen(false);
    setDraft(null);
    setServerError(null);
    setConfirmOpen(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setOpen(true);
      return;
    }
    if (!dirty) {
      close();
      return;
    }
    // Unsaved edits: ask before throwing them away.
    focusAfterConfirm.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setConfirmOpen(true);
  };

  const edit = (patch: Partial<NoticeDraft>) => {
    if (!current) return;
    setDraft({ ...current, ...patch });
    setServerError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!current || !canSave) return;
    try {
      await save.mutateAsync(toNoticePayload(current));
      toast.success("Aviso actualizado");
      close();
    } catch (error) {
      // A refusal that names the text goes next to the text box; anything else (offline, 5xx...) is a toast.
      const fieldMessage = getFieldError(error, "text");
      if (fieldMessage) {
        setServerError(fieldMessage);
        textareaRef.current?.focus();
      } else {
        toast.error(supportChatErrorMessage(error, "No se pudo guardar el aviso."));
      }
    }
  };

  const discard = () => {
    // Both dialogs close: focus belongs to the button that opened the first one.
    focusAfterConfirm.current = triggerRef.current;
    close();
  };

  const caption = saved ? noticeEditedCaption(saved) : null;

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="Aviso fijo del chat"
        description={DESCRIPTION}
        onSubmit={handleSubmit}
        isSubmitting={save.isPending}
        submitDisabled={!canSave}
        noValidate
        className="sm:max-w-xl"
        // A long form on a phone: the buttons stay in view, side by side, at the bottom edge of the dialog.
        footerClassName="max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-6 max-sm:-mb-6 max-sm:flex-row max-sm:gap-2 max-sm:border-t max-sm:bg-background max-sm:px-6 max-sm:py-3 max-sm:[&>button]:flex-1"
        trigger={
          <Button ref={triggerRef} type="button" variant="outline" className="rounded-xl">
            <Pin className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" />
            Aviso para restaurantes
            {saved ? (
              <StatusPill tone={saved.enabled ? "success" : "neutral"} className="ml-2">
                {saved.enabled ? "Activo" : "Desactivado"}
              </StatusPill>
            ) : (
              notice.isPending && <Skeleton aria-hidden="true" className="ml-2 h-5 w-16 rounded-full" />
            )}
          </Button>
        }
      >
        {current && check ? (
          <>
            <NoticeEditor
              text={current.text}
              enabled={current.enabled}
              check={check}
              serverError={serverError}
              disabled={save.isPending}
              textareaRef={textareaRef}
              onTextChange={(text) => edit({ text })}
              onEnabledChange={(enabled) => edit({ enabled })}
            />
            <NoticePreview text={check.text} enabled={current.enabled} />
            {caption && <p className="text-xs text-zinc-500 [overflow-wrap:anywhere] dark:text-zinc-400">{caption}</p>}
          </>
        ) : notice.isPending ? (
          <NoticeSkeleton />
        ) : (
          <ErrorState message="No se pudo cargar el aviso." onRetry={() => void notice.refetch()} />
        )}
      </FormDialog>
      {/* A sibling of the form dialog, not a child: a nested modal inside the <form> would bubble its events into it. */}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="¿Descartar los cambios?"
        description="Tenés cambios sin guardar en el aviso. Si salís ahora, se pierden."
        confirmLabel="Descartar"
        cancelLabel="Seguir editando"
        destructive
        onConfirm={discard}
        onCloseAutoFocus={(event) => {
          const target = focusAfterConfirm.current;
          if (!target) return;
          event.preventDefault();
          target.focus({ preventScroll: true });
        }}
      />
    </>
  );
}
