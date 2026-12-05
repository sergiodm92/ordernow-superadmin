"use client";

import { useEffect, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Download, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/common/ErrorState";
import type { ReceiptFile } from "../services/billingService";
import { receiptDownloadErrorMessage } from "../utils/billingErrors";
import { isImageReceipt, isPdfReceipt, isPreviewableReceipt, receiptBlobForUrl, receiptDownloadName } from "../utils/receiptFile";

interface ReceiptViewerProps {
  /** The file, read through the authenticated client (`useReceipt` or `usePaymentClaimReceipt`). */
  receipt: UseQueryResult<ReceiptFile>;
  /** What the sender called the file. Shown only (the name of the preview): the download is named by `downloadId`. */
  fileName: string;
  /** The id the download is named after: the payment's, or the claim's. */
  downloadId: string;
  /** Whose receipt it is, to word a failure: a payment's, or one a restaurant sent. */
  of: "payment" | "claim";
}

/**
 * The body of a receipt dialog. The file sits in a private bucket and the API streams it behind the bearer token,
 * so it is downloaded through the authenticated client into a Blob and shown from an object URL (a plain link or
 * `<img src>` to the API could not send the token). The URL is revoked as soon as it is not shown.
 *
 * A blob URL runs in the panel's own origin, and the backend's CSP sandbox and nosniff headers do not travel with
 * a Blob. So only the four receipt types (PDF, JPEG, PNG, WebP) are shown or opened; any other type is re-wrapped
 * as an octet-stream and can only be downloaded. The download is named from the id, never the sender's file name.
 */
export function ReceiptViewer({ receipt, fileName, downloadId, of }: ReceiptViewerProps) {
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

  if (receipt.isError) return <ErrorState message={receiptDownloadErrorMessage(receipt.error, of)} onRetry={() => receipt.refetch()} />;

  if (!file || !url) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500 dark:text-zinc-400">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Cargando el comprobante...
      </div>
    );
  }

  const previewable = isPreviewableReceipt(file.contentType);
  return (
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
          <a href={url} download={receiptDownloadName(downloadId, file.contentType)}>
            <Download className="mr-2 h-4 w-4" aria-hidden="true" />
            Descargar
          </a>
        </Button>
      </div>
    </div>
  );
}
