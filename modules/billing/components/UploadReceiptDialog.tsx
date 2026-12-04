"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useUploadReceipt } from "../hooks/useBilling";
import type { BillingPayment } from "../types/billing";
import { billingErrorMessage } from "../utils/billingErrors";
import { describePayment, formatDay } from "../utils/billingFormat";
import { ReceiptFileField } from "./ReceiptFileField";

interface UploadReceiptDialogProps {
  /** The payment that gets the receipt. Kept while the dialog fades out. */
  payment: BillingPayment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Uploads the receipt of a payment, or replaces the one it has (a payment has exactly one). */
export function UploadReceiptDialog({ payment, open, onOpenChange }: UploadReceiptDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const upload = useUploadReceipt();

  const existing = payment?.receipt ?? null;

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setFile(null);
      setFileError(undefined);
      setSubmitError(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!payment) return;
    if (!file) {
      setFileError("Elige el archivo del comprobante.");
      return;
    }
    setSubmitError(null);
    try {
      await upload.mutateAsync({ paymentId: payment.id, file });
    } catch (error) {
      // A failure the panel has wording for is shown here; any other was already toasted by the interceptor.
      setSubmitError(billingErrorMessage(error) ?? null);
      return;
    }
    toast.success(existing ? "Comprobante reemplazado" : "Comprobante subido");
    handleOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={existing ? "Reemplazar el comprobante" : "Subir el comprobante"}
      description={payment ? describePayment(payment) : undefined}
      onSubmit={handleSubmit}
      submitLabel={existing ? "Reemplazar" : "Subir comprobante"}
      isSubmitting={upload.isPending}
      noValidate
    >
      {existing && (
        <InlineNotice tone="info">
          Este pago ya tiene un comprobante ({existing.fileName}, subido el {formatDay(existing.uploadedAt)}). El nuevo lo reemplaza.
        </InlineNotice>
      )}
      <ReceiptFileField
        id="upload-receipt-file"
        label="Comprobante"
        file={file}
        error={fileError}
        disabled={upload.isPending}
        onSelect={(picked, problem) => {
          setFile(picked);
          setFileError(problem);
          setSubmitError(null);
        }}
      />
      {submitError && (
        <InlineNotice tone="warning" role="alert">
          {submitError}
        </InlineNotice>
      )}
    </FormDialog>
  );
}
