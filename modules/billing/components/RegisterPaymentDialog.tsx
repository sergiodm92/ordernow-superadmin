"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { FormField } from "@/components/common/FormField";
import { InlineNotice } from "@/components/common/InlineNotice";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useEstablishmentBilling, useRegisterPayment, useUploadReceipt } from "../hooks/useBilling";
import { PendingCancellationNotice } from "./PendingCancellationNotice";
import type { BillablePlanType, BillingPayment, EstablishmentBilling, ManualPaymentMethod } from "../types/billing";
import { parseDateInput, startOfDayInstant, toDateInputValue } from "../utils/billingDates";
import { billingErrorMessage } from "../utils/billingErrors";
import { formatDate, formatMoney } from "../utils/billingFormat";
import { PAYMENT_METHODS, paymentMethodLabel, planTypeLabel } from "../utils/billingLabels";
import {
  MAX_PAYMENT_MONTHS,
  MIN_PAYMENT_MONTHS,
  amountDiffersFromQuote,
  coveragePreview,
  findQuotePrice,
  formatAmountInput,
  parseAmountInput,
  quotePayment,
} from "../utils/paymentQuote";
import {
  PAYMENT_NOTES_MAX_LENGTH,
  PAYMENT_REFERENCE_MAX_LENGTH,
  parseMonths,
  toRegisterPaymentBody,
  validateRegisterPayment,
  type RegisterPaymentErrors,
  type RegisterPaymentForm,
} from "../validations/registerPaymentValidation";
import { EstablishmentPicker } from "./EstablishmentPicker";
import { DATE_INPUT_CLASS, FORM_INPUT_CLASS, SELECT_CLASS } from "./formClasses";
import { ReceiptFileField } from "./ReceiptFileField";

/**
 * The plan a payment is for until the admin picks one: the plan the restaurant has now when it is paid (a
 * renewal), else the first plan of the price list that has a price.
 */
export const defaultPlanType = (billing: EstablishmentBilling | undefined): BillablePlanType | "" => {
  if (!billing) return "";
  const prices = billing.quote.prices;
  const current = billing.entitlement.planType;
  if (current && prices.some((price) => price.planType === current)) return current;
  return (prices.find((price) => price.monthlyPriceArs != null) ?? prices[0])?.planType ?? "";
};

interface RegisterPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A restaurant already chosen (the shortcut of its page). The admin can still pick another. */
  initialEstablishmentId?: number | null;
  /** The payment was saved but its receipt could not be uploaded: the toast offers "Subir de nuevo", which calls this so the page opens its upload dialog. */
  onReceiptUploadFailed?: (payment: BillingPayment) => void;
}

/**
 * "Registrar pago": records money received in cash or by transfer for ONE restaurant, with an optional receipt
 * that goes up right after the payment is saved. The amount follows the quote of the restaurant (the list price
 * of the months, less the discount it would get) until the admin types one; the server records what is typed.
 */
export function RegisterPaymentDialog({ open, onOpenChange, initialEstablishmentId = null, onReceiptUploadFailed }: RegisterPaymentDialogProps) {
  // undefined = not touched yet: follows `initialEstablishmentId`.
  const [establishmentChoice, setEstablishmentChoice] = useState<number | null | undefined>(undefined);
  const [planChoice, setPlanChoice] = useState<BillablePlanType | "">("");
  const [months, setMonths] = useState("1");
  const [periodStart, setPeriodStart] = useState("");
  // null = the amount follows the quote.
  const [amountText, setAmountText] = useState<string | null>(null);
  const [method, setMethod] = useState<ManualPaymentMethod>("BANK_TRANSFER");
  // "" = today.
  const [paidAt, setPaidAt] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [errors, setErrors] = useState<RegisterPaymentErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const register = useRegisterPayment();
  const uploadReceipt = useUploadReceipt();
  // One flag for the whole sequence (register, then the receipt): the buttons stay disabled in between.
  const [isSubmitting, setIsSubmitting] = useState(false);

  const now = new Date();
  const establishmentId = establishmentChoice === undefined ? initialEstablishmentId : establishmentChoice;
  const billingQuery = useEstablishmentBilling(establishmentId, open);
  const billing = billingQuery.data;
  const quote = billing?.quote;

  const planType = planChoice || defaultPlanType(billing);
  const monthsNumber = parseMonths(months);
  const paymentQuote = planType ? quotePayment(quote, planType, monthsNumber) : null;
  const amount = amountText ?? (paymentQuote ? formatAmountInput(paymentQuote.expectedAmount) : "");
  const typedAmount = parseAmountInput(amount);
  const amountIsOffQuote = paymentQuote !== null && typedAmount !== undefined && amountDiffersFromQuote(typedAmount, paymentQuote);
  const planWithoutPrice = !!quote && !!planType && findQuotePrice(quote, planType)?.monthlyPriceArs == null;

  const form: RegisterPaymentForm = {
    establishmentId,
    planType,
    months,
    periodStart,
    amount,
    method,
    paidAt: paidAt || toDateInputValue(now),
    reference,
    notes,
  };

  // Where the coverage would start: the day typed, or where the quote says the restaurant's coverage ends.
  const typedStart = periodStart ? parseDateInput(periodStart) : null;
  const coverageStart = typedStart ? startOfDayInstant(typedStart, now) : quote ? new Date(quote.nextPeriodStart) : null;
  const preview = coverageStart ? coveragePreview(coverageStart, monthsNumber) : null;

  // A provider subscription that is still in force makes the server refuse the payment (409): say so before.
  const billedByProvider = billing?.entitlement.source === "SUBSCRIPTION" && billing.entitlement.state !== "ENDING";

  const clearError = (field: keyof RegisterPaymentForm) => setErrors((current) => ({ ...current, [field]: undefined }));

  const reset = () => {
    setEstablishmentChoice(undefined);
    setPlanChoice("");
    setMonths("1");
    setPeriodStart("");
    setAmountText(null);
    setMethod("BANK_TRANSFER");
    setPaidAt("");
    setReference("");
    setNotes("");
    setFile(null);
    setFileError(undefined);
    setErrors({});
    setSubmitError(null);
  };

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) reset();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // A second submit while the first is in flight would register the payment twice (there is no idempotency key).
    if (isSubmitting) return;
    const found = validateRegisterPayment(form, now);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitError(null);
    setIsSubmitting(true);
    try {
      let payment: BillingPayment;
      try {
        payment = await register.mutateAsync(toRegisterPaymentBody(form, now));
      } catch (error) {
        // A refusal the panel words (a provider bills the owner, the plan has no price) is shown in the dialog;
        // any other failure was already toasted by the interceptor. Nothing was saved: the form stays as it is.
        setSubmitError(billingErrorMessage(error) ?? null);
        return;
      }

      // From here the payment EXISTS. Whatever happens to the receipt, the payment is kept and the dialog closes.
      if (file) {
        try {
          // silent: the toast below tells the failure, so the interceptor must not add a second one.
          await uploadReceipt.mutateAsync({ paymentId: payment.id, file, silent: true });
          toast.success("Pago registrado con su comprobante");
        } catch (error) {
          const reasonText = billingErrorMessage(error);
          toast.error(
            `El pago quedó registrado, pero el comprobante no se pudo subir${reasonText ? `: ${reasonText}` : "."} Puedes subirlo de nuevo desde la fila del pago.`,
            onReceiptUploadFailed
              ? { duration: 15000, action: { label: "Subir de nuevo", onClick: () => onReceiptUploadFailed(payment) } }
              : { duration: 15000 }
          );
        }
      } else {
        toast.success("Pago registrado");
      }
      handleOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const planOptions = quote?.prices ?? [];
  // Without a restaurant the button stays on, so that submitting says what is missing.
  const submitDisabled = planWithoutPrice || (establishmentId !== null && billingQuery.isPending);

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Registrar pago"
      description="Registra el dinero que recibiste en efectivo o por transferencia. El restaurante queda cubierto por el plan y los meses que elijas."
      onSubmit={handleSubmit}
      submitLabel="Registrar pago"
      isSubmitting={isSubmitting}
      submitDisabled={submitDisabled}
      noValidate
      className="sm:max-w-xl"
    >
      <InlineNotice tone="info" role="note">
        <p>
          Al registrarlo, el dueño recibe un email con el detalle (monto, plan, período, referencia). Registrarlo dos veces le manda dos, y un
          monto mal escrito también le llega.
        </p>
        <p className="mt-1">
          Registrar dos veces el mismo pago lo duplica. Si te equivocas, anula el que sobra desde la lista de pagos: anular no le manda otro email.
        </p>
      </InlineNotice>

      <FormField label="Restaurante" htmlFor="register-payment-establishment" error={errors.establishmentId} errorId="register-payment-establishment-error">
        <EstablishmentPicker
          id="register-payment-establishment"
          value={establishmentId}
          disabled={isSubmitting}
          aria-invalid={errors.establishmentId ? true : undefined}
          aria-describedby={errors.establishmentId ? "register-payment-establishment-error" : undefined}
          onChange={(id) => {
            setEstablishmentChoice(id);
            // Each restaurant has its own plans and prices: start over with the plan it suggests.
            setPlanChoice("");
            clearError("establishmentId");
            clearError("planType");
          }}
        />
        {establishmentId !== null && billingQuery.isPending && (
          <p role="status" className="text-xs text-zinc-500 dark:text-zinc-400">
            Cargando la cotización del restaurante...
          </p>
        )}
        {establishmentId !== null && billingQuery.isError && (
          <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
            No se pudo cargar la cotización del restaurante.{" "}
            <button
              type="button"
              onClick={() => billingQuery.refetch()}
              className="font-medium text-brand-dark underline-offset-2 hover:underline dark:text-brand-lighter"
            >
              Reintentar
            </button>
          </p>
        )}
      </FormField>

      {establishmentId !== null && billing?.cancellation && (
        <PendingCancellationNotice cancellations={[{ establishmentId, endsAt: billing.cancellation.endsAt }]} />
      )}

      {billedByProvider && (
        <InlineNotice tone="warning" role="alert">
          Este restaurante tiene una suscripción con un proveedor (Stripe o Mercado Pago). Si sigue en vigencia, el servidor va a rechazar el pago:
          el dueño tiene que cancelarla antes.
        </InlineNotice>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Plan" htmlFor="register-payment-plan" error={errors.planType} errorId="register-payment-plan-error">
          <select
            id="register-payment-plan"
            className={SELECT_CLASS}
            value={planType}
            disabled={isSubmitting || planOptions.length === 0}
            aria-invalid={errors.planType ? true : undefined}
            aria-describedby={errors.planType ? "register-payment-plan-error" : undefined}
            onChange={(event) => {
              setPlanChoice(event.target.value as BillablePlanType);
              clearError("planType");
            }}
          >
            {planOptions.length === 0 && <option value="">{establishmentId === null ? "Elige primero el restaurante" : "Sin planes"}</option>}
            {planOptions.map((price) => (
              <option key={price.planType} value={price.planType}>
                {price.displayName || planTypeLabel(price.planType)} ·{" "}
                {price.monthlyPriceArs == null ? "sin precio" : `${formatMoney(price.monthlyPriceArs, "ARS")} por mes`}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Meses que paga" htmlFor="register-payment-months" error={errors.months} errorId="register-payment-months-error">
          <Input
            id="register-payment-months"
            type="number"
            inputMode="numeric"
            min={MIN_PAYMENT_MONTHS}
            max={MAX_PAYMENT_MONTHS}
            step={1}
            value={months}
            disabled={isSubmitting}
            aria-invalid={errors.months ? true : undefined}
            aria-describedby={errors.months ? "register-payment-months-error" : undefined}
            onChange={(event) => {
              setMonths(event.target.value);
              clearError("months");
            }}
            className={FORM_INPUT_CLASS}
          />
        </FormField>
      </div>

      {planWithoutPrice && (
        <InlineNotice tone="warning" role="alert">
          El plan {planTypeLabel(planType)} todavía no tiene precio mensual en pesos, así que no se puede registrar un pago de este plan. Cárgalo en
          Planes y vuelve a intentarlo.
        </InlineNotice>
      )}

      <FormField label="Inicio del período (opcional)" htmlFor="register-payment-start" error={errors.periodStart} errorId="register-payment-start-error">
        <Input
          id="register-payment-start"
          type="date"
          value={periodStart}
          disabled={isSubmitting}
          aria-invalid={errors.periodStart ? true : undefined}
          aria-describedby={errors.periodStart ? "register-payment-start-error register-payment-coverage" : "register-payment-coverage"}
          onChange={(event) => {
            setPeriodStart(event.target.value);
            clearError("periodStart");
          }}
          className={DATE_INPUT_CLASS}
        />
        <p id="register-payment-coverage" className="text-xs text-zinc-600 dark:text-zinc-400">
          {preview ? (
            <>
              <span className="font-medium">
                Cubre del {formatDate(preview.start.toISOString())} al {formatDate(preview.end.toISOString())}.
              </span>{" "}
              Es una estimación: el servidor decide las fechas.
            </>
          ) : (
            "Si lo dejas vacío, empieza cuando termina la cobertura que ya tiene (o ahora, si no tiene)."
          )}
        </p>
      </FormField>

      <FormField label="Monto recibido (ARS)" htmlFor="register-payment-amount" error={errors.amount} errorId="register-payment-amount-error">
        <Input
          id="register-payment-amount"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          disabled={isSubmitting}
          aria-invalid={errors.amount ? true : undefined}
          aria-describedby={["register-payment-quote", errors.amount ? "register-payment-amount-error" : null].filter(Boolean).join(" ")}
          onChange={(event) => {
            setAmountText(event.target.value);
            clearError("amount");
          }}
          className={FORM_INPUT_CLASS}
        />
        <p id="register-payment-quote" className="text-xs text-zinc-600 dark:text-zinc-400">
          {paymentQuote ? (
            <>
              Cotización: <span className="font-medium">{formatMoney(paymentQuote.expectedAmount, "ARS")}</span> (
              {formatMoney(paymentQuote.listAmount, "ARS")} de lista por {paymentQuote.months} {paymentQuote.months === 1 ? "mes" : "meses"}
              {paymentQuote.discountPercent ? `, menos ${paymentQuote.discountPercent} % de la bonificación vigente` : ""}).
            </>
          ) : (
            "Escribe lo que recibiste. Cuando elijas restaurante y plan, se completa con la cotización."
          )}
        </p>
        {amountIsOffQuote && paymentQuote && typedAmount !== undefined && (
          <InlineNotice tone="warning" role="status">
            <p>
              El monto que escribiste ({formatMoney(typedAmount, "ARS")}) no coincide con la cotización (
              {formatMoney(paymentQuote.expectedAmount, "ARS")}). Se registra exactamente lo que escribas.
            </p>
            <button
              type="button"
              onClick={() => setAmountText(null)}
              className="mt-1 font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
            >
              Usar la cotización
            </button>
          </InlineNotice>
        )}
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Cómo llegó el dinero" htmlFor="register-payment-method">
          <select
            id="register-payment-method"
            className={SELECT_CLASS}
            value={method}
            disabled={isSubmitting}
            onChange={(event) => setMethod(event.target.value as ManualPaymentMethod)}
          >
            {PAYMENT_METHODS.map((value) => (
              <option key={value} value={value}>
                {paymentMethodLabel(value)}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Fecha del pago" htmlFor="register-payment-paid-at" error={errors.paidAt} errorId="register-payment-paid-at-error">
          <Input
            id="register-payment-paid-at"
            type="date"
            value={form.paidAt}
            max={toDateInputValue(now)}
            disabled={isSubmitting}
            aria-invalid={errors.paidAt ? true : undefined}
            aria-describedby={errors.paidAt ? "register-payment-paid-at-error" : undefined}
            onChange={(event) => {
              setPaidAt(event.target.value);
              clearError("paidAt");
            }}
            className={DATE_INPUT_CLASS}
          />
        </FormField>
      </div>

      <FormField label="Referencia (opcional)" htmlFor="register-payment-reference" error={errors.reference} errorId="register-payment-reference-error">
        <Input
          id="register-payment-reference"
          value={reference}
          maxLength={PAYMENT_REFERENCE_MAX_LENGTH}
          autoComplete="off"
          disabled={isSubmitting}
          placeholder="Ej.: número de operación de la transferencia"
          aria-invalid={errors.reference ? true : undefined}
          aria-describedby={["register-payment-reference-hint", errors.reference ? "register-payment-reference-error" : null].filter(Boolean).join(" ")}
          onChange={(event) => {
            setReference(event.target.value);
            clearError("reference");
          }}
          className={FORM_INPUT_CLASS}
        />
        <p id="register-payment-reference-hint" className="text-xs text-zinc-500 dark:text-zinc-400">
          Los administradores del restaurante la ven en su historial de facturación, y el dueño la lee en el email que le avisa del pago.
        </p>
      </FormField>

      <FormField label="Notas internas (opcional)" htmlFor="register-payment-notes" error={errors.notes} errorId="register-payment-notes-error">
        <Textarea
          id="register-payment-notes"
          value={notes}
          maxLength={PAYMENT_NOTES_MAX_LENGTH}
          rows={2}
          disabled={isSubmitting}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={["register-payment-notes-hint", errors.notes ? "register-payment-notes-error" : null].filter(Boolean).join(" ")}
          onChange={(event) => {
            setNotes(event.target.value);
            clearError("notes");
          }}
          className={FORM_INPUT_CLASS}
        />
        <p id="register-payment-notes-hint" className="text-xs text-zinc-500 dark:text-zinc-400">
          Solo las ve el equipo de OrderNow: el restaurante NO las ve.
        </p>
      </FormField>

      <ReceiptFileField
        id="register-payment-receipt"
        label="Comprobante (opcional)"
        file={file}
        error={fileError}
        disabled={isSubmitting}
        onSelect={(picked, problem) => {
          setFile(picked);
          setFileError(problem);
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
