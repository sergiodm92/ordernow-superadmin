"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState } from "@/components/common/ErrorState";
import { useReceipt } from "../hooks/useBilling";
import type { BillingPayment } from "../types/billing";
import { describePayment, formatDay } from "../utils/billingFormat";
import { receiptDownloadErrorMessage } from "../utils/billingErrors";
import { formatFileSize, isImageReceipt, isPdfReceipt, isPreviewableReceipt, receiptBlobForUrl, receiptDownloadName } from "../utils/receiptFile";

interface ReceiptDialogProps {
  /** The payment whose receipt is shown. Kept while the dialog fades out. */
  payment: BillingPayment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Shows the receipt of a payment. The file sits in a private bucket and the API streams it behind the bearer
 * token, so it is downloaded through the authenticated client into a Blob and shown from an object URL (a
 * plain link or `<img src>` to the API could not send the token). The URL is revoked as soon as it is not shown.
 *
 * A blob URL runs in the panel's own origin, and the backend's CSP sandbox and nosniff headers do not travel with
 * a Blob. So only the four receipt types (PDF, JPEG, PNG, WebP) are shown or opened; any other type is re-wrapped
 * as an octet-stream and can only be downloaded. The download is named from the payment, never the sender's file name.
 */
export function ReceiptDialog({ payment, open, onOpenChange }: ReceiptDialogProps) {
  const receipt = useReceipt(open && payment ? payment.id : null);
  const file = receipt.data;

  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(receiptBlobForUrl(file.blob, file.contentType));
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const meta = payment?.receipt;
  // Shown on screen only: it is what the sender called the file.
  const fileName = meta?.fileName ?? "comprobante";
  const previewable = file ? isPreviewableReceipt(file.contentType) : false;
  const downloadName = receiptDownloadName(payment?.id ?? "pago", file?.contentType);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Comprobante del pago</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {payment ? describePayment(payment) : "Comprobante"}
            {meta ? ` · ${fileName} (${formatFileSize(meta.sizeBytes)}), subido el ${formatDay(meta.uploadedAt)}` : ""}
          </DialogDescription>
        </DialogHeader>

        {receipt.isError ? (
          <ErrorState message={receiptDownloadErrorMessage(receipt.error)} onRetry={() => receipt.refetch()} />
        ) : !file || !url ? (
          <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500 dark:text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Cargando el comprobante...
          </div>
        ) : (
          <div className="space-y-3">
            {isImageReceipt(file.contentType) ? (
              // eslint-disable-next-line @next/next/no-img-element -- an object URL of a Blob: next/image cannot optimize it
              <img src={url} alt={`Comprobante: ${fileName}`} className="mx-auto max-h-[60vh] w-auto max-w-full rounded-md border" />
            ) : isPdfReceipt(file.contentType) ? (
              <iframe src={url} title={`Comprobante: ${fileName}`} className="h-[60vh] w-full rounded-md border" />
            ) : (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">Este tipo de archivo no se puede mostrar aquí. Descárgalo para verlo.</p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {previewable && (
                <Button asChild variant="outline" size="sm">
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />
                    Abrir en otra pestaña
                  </a>
                </Button>
              )}
              <Button asChild variant="brand" size="sm">
                <a href={url} download={downloadName}>
                  <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                  Descargar
                </a>
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
