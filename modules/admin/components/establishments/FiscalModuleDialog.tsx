"use client";

import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useFiscalModuleAdmin } from "../../hooks/useFiscalModuleAdmin";
import {
  FISCAL_MODULE_TEXT as TEXT,
  fiscalModuleErrorOutcome,
  lastChangeText,
  profileStatusText,
} from "../../utils/fiscalModuleText";

interface FiscalModuleDialogProps {
  establishment: { id: number; name: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Enables or disables the invoicing module of one establishment. The state is read every time the dialog
 * opens (nothing is requested before), only the opposite action is offered, and it is applied after an
 * explicit confirmation. Every failure is explained here: the calls skip the global error toast.
 */
export function FiscalModuleDialog({ establishment, open, onOpenChange }: FiscalModuleDialogProps) {
  const { query, mutation } = useFiscalModuleAdmin(establishment.id, open);
  const [confirming, setConfirming] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setConfirming(false);
      setActionError(null);
      mutation.reset();
    }
    onOpenChange(next);
  };

  const status = query.data;
  // A value is only acted on once the read in progress has finished, so it is never a stale one.
  const settled = status !== undefined && !query.isFetching && !query.isError;
  const target = status ? !status.enabled : false;

  const handleConfirm = () => {
    if (mutation.isPending) return;
    setActionError(null);
    mutation.mutate(target, {
      onSuccess: () => {
        toast.success(target ? TEXT.successEnabled(establishment.name) : TEXT.successDisabled(establishment.name));
        handleOpenChange(false);
      },
      onError: (error) => {
        const outcome = fiscalModuleErrorOutcome(error);
        setActionError(outcome.message);
        setConfirming(false);
        if (outcome.reread) void query.refetch();
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{TEXT.title(establishment.name)}</DialogTitle>
          <DialogDescription>{TEXT.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {actionError && (
            <InlineNotice tone="warning" icon={AlertCircle} role="alert">
              {actionError}
            </InlineNotice>
          )}

          {query.isFetching ? (
            <div role="status" aria-label={TEXT.loading} className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span>{TEXT.loading}</span>
            </div>
          ) : query.isError ? (
            <div className="space-y-3">
              <InlineNotice tone="warning" icon={AlertCircle} role="alert">
                {fiscalModuleErrorOutcome(query.error).message}
              </InlineNotice>
              <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
                {TEXT.retry}
              </Button>
            </div>
          ) : status ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{TEXT.stateLabel}</dt>
              <dd className="font-medium">{status.enabled ? TEXT.enabled : TEXT.disabled}</dd>
              <dt className="text-muted-foreground">{TEXT.lastChangeLabel}</dt>
              <dd>{lastChangeText(status.changedBy, status.changedAt)}</dd>
              <dt className="text-muted-foreground">{TEXT.profileLabel}</dt>
              <dd>{profileStatusText(status.profileStatus)}</dd>
            </dl>
          ) : null}

          {settled && confirming && (
            <section
              aria-labelledby="fiscal-module-confirm-title"
              className="space-y-2 rounded-lg border border-zinc-200 p-3 text-sm dark:border-white/10"
            >
              <h3 id="fiscal-module-confirm-title" className="font-semibold">
                {target ? TEXT.confirmEnableTitle : TEXT.confirmDisableTitle}
              </h3>
              <p>{TEXT.establishmentLine(establishment.name, establishment.id)}</p>
              <ul className="list-disc space-y-1 pl-5">
                {(target ? TEXT.enableConsequences : TEXT.disableConsequences).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <DialogFooter>
          {settled && confirming ? (
            <>
              <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => setConfirming(false)}>
                {TEXT.cancel}
              </Button>
              <Button
                type="button"
                variant={target ? "default" : "destructive"}
                disabled={mutation.isPending}
                onClick={handleConfirm}
              >
                {mutation.isPending ? TEXT.sending : target ? TEXT.confirmEnable : TEXT.confirmDisable}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                {TEXT.close}
              </Button>
              {settled && (
                <Button
                  type="button"
                  variant={target ? "default" : "destructive"}
                  onClick={() => {
                    setActionError(null);
                    setConfirming(true);
                  }}
                >
                  {target ? TEXT.enable : TEXT.disable}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
