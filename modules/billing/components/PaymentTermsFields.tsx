"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { FormField } from "@/components/common/FormField";
import { InlineNotice } from "@/components/common/InlineNotice";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { BillablePlanType, EstablishmentBilling, ManualPaymentMethod } from "../types/billing";
import { toDateInputValue } from "../utils/billingDates";
import { formatDate, formatMoney } from "../utils/billingFormat";
import { PAYMENT_METHODS, paymentMethodLabel, planTypeLabel } from "../utils/billingLabels";
import { MAX_PAYMENT_MONTHS, MIN_PAYMENT_MONTHS } from "../utils/paymentQuote";
import { PAYMENT_NOTES_MAX_LENGTH, PAYMENT_REFERENCE_MAX_LENGTH } from "../validations/registerPaymentValidation";
import { DATE_INPUT_CLASS, FORM_INPUT_CLASS, SELECT_CLASS } from "./formClasses";
import { PendingCancellationNotice } from "./PendingCancellationNotice";
import { isOnFreePlan, type PaymentFormState } from "./usePaymentForm";

/** Under the restaurant of a payment dialog: its quote is loading, or could not be loaded (with a retry). */
export function QuoteLoadStatus({ query }: { query: Pick<UseQueryResult<EstablishmentBilling>, "isPending" | "isError" | "refetch"> }) {
  if (query.isPending) {
    return (
      <p role="status" className="text-xs text-zinc-500 dark:text-zinc-400">
        Cargando la cotización del restaurante...
      </p>
    );
  }
  if (query.isError) {
    return (
      <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
        No se pudo cargar la cotización del restaurante.{" "}
        <button
          type="button"
          onClick={() => query.refetch()}
          className="font-medium text-brand-dark underline-offset-2 hover:underline dark:text-brand-lighter"
        >
          Reintentar
        </button>
      </p>
    );
  }
  return null;
}

interface PaymentTermsFieldsProps {
  terms: PaymentFormState;
  /** Prefix of the ids of the fields (one per dialog, so two dialogs never share an id). */
  idPrefix: string;
  /** null until a restaurant is chosen. */
  establishmentId: number | null;
  billing: EstablishmentBilling | undefined;
  disabled: boolean;
  /** Said under "Fecha del pago" (where its default comes from), when there is something to say. */
  paidAtHint?: string;
}

/**
 * The terms of a manual payment of ONE restaurant (see `usePaymentForm`), with the warnings that depend on the
 * restaurant: its pending cancellation, a subscription a provider may bill, a plan without a price, an amount that is
 * not the quote. Shared by "Registrar pago" and "Confirmar pago".
 */
export function PaymentTermsFields({ terms, idPrefix, establishmentId, billing, disabled, paidAtHint }: PaymentTermsFieldsProps) {
  const { form, errors, clearError, quote, planType, paymentQuote, typedAmount, amountIsOffQuote, planWithoutPrice, planMissing, preview, now } =
    terms;
  const id = (field: string) => `${idPrefix}-${field}`;
  const planOptions = quote?.prices ?? [];

  return (
    <>
      {establishmentId !== null && billing?.cancellation && (
        <PendingCancellationNotice cancellations={[{ establishmentId, endsAt: billing.cancellation.endsAt }]} />
      )}

      {terms.billedByProvider && (
        <InlineNotice tone="warning" role="alert">
          Este restaurante está cubierto por la suscripción de su dueño. Si la cobra un proveedor (Stripe o Mercado Pago) y sigue en vigencia,
          el servidor va a rechazar el pago: el dueño tiene que cancelarla antes. Si es un plan que asignó OrderNow, el pago se registra igual.
        </InlineNotice>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Plan" htmlFor={id("plan")} error={errors.planType} errorId={id("plan-error")}>
          <select
            id={id("plan")}
            className={SELECT_CLASS}
            value={planType}
            disabled={disabled || planOptions.length === 0}
            aria-invalid={errors.planType ? true : undefined}
            aria-describedby={[planMissing ? id("plan-missing") : null, errors.planType ? id("plan-error") : null].filter(Boolean).join(" ") || undefined}
            onChange={(event) => {
              terms.setPlanChoice(event.target.value as BillablePlanType);
              clearError("planType");
            }}
          >
            {planOptions.length === 0 && <option value="">{establishmentId === null ? "Elige primero el restaurante" : "Sin planes"}</option>}
            {planOptions.length > 0 && !planType && (
              <option value="" disabled>
                Elige el plan
              </option>
            )}
            {planOptions.map((price) => (
              <option key={price.planType} value={price.planType}>
                {price.displayName || planTypeLabel(price.planType)} ·{" "}
                {price.monthlyPriceArs == null ? "sin precio" : `${formatMoney(price.monthlyPriceArs, "ARS")} por mes`}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Meses que paga" htmlFor={id("months")} error={errors.months} errorId={id("months-error")}>
          <Input
            id={id("months")}
            type="number"
            inputMode="numeric"
            min={MIN_PAYMENT_MONTHS}
            max={MAX_PAYMENT_MONTHS}
            step={1}
            value={form.months}
            disabled={disabled}
            aria-invalid={errors.months ? true : undefined}
            aria-describedby={errors.months ? id("months-error") : undefined}
            onChange={(event) => {
              terms.setMonths(event.target.value);
              clearError("months");
            }}
            className={FORM_INPUT_CLASS}
          />
        </FormField>
      </div>

      {planMissing && (
        <InlineNotice tone="warning" role="status">
          <p id={id("plan-missing")}>
            {terms.requestedPlanUnavailable
              ? "Elige el plan a propósito: no se sugiere ninguno porque el plan que pidió el restaurante no está activo. El botón se habilita cuando lo elijas."
              : isOnFreePlan(billing)
                ? "Elige el plan a propósito: este local está en el plan Free y no tiene un plan pago anterior para sugerir. El botón se habilita cuando lo elijas."
                : "Elige el plan a propósito: este local está bloqueado y no tiene un plan anterior para sugerir. El botón se habilita cuando lo elijas."}
          </p>
        </InlineNotice>
      )}

      {planWithoutPrice && (
        <InlineNotice tone="warning" role="alert">
          El plan {planTypeLabel(planType)} todavía no tiene precio mensual en pesos, así que no se puede registrar un pago de este plan. Cárgalo en
          Planes y vuelve a intentarlo.
        </InlineNotice>
      )}

      <FormField label="Inicio del período (opcional)" htmlFor={id("start")} error={errors.periodStart} errorId={id("start-error")}>
        <Input
          id={id("start")}
          type="date"
          value={form.periodStart}
          disabled={disabled}
          aria-invalid={errors.periodStart ? true : undefined}
          aria-describedby={errors.periodStart ? `${id("start-error")} ${id("coverage")}` : id("coverage")}
          onChange={(event) => {
            terms.setPeriodStart(event.target.value);
            clearError("periodStart");
          }}
          className={DATE_INPUT_CLASS}
        />
        <p id={id("coverage")} className="text-xs text-zinc-600 dark:text-zinc-400">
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

      <FormField label="Monto recibido (ARS)" htmlFor={id("amount")} error={errors.amount} errorId={id("amount-error")}>
        <Input
          id={id("amount")}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={form.amount}
          disabled={disabled}
          aria-invalid={errors.amount ? true : undefined}
          aria-describedby={[id("quote"), errors.amount ? id("amount-error") : null].filter(Boolean).join(" ")}
          onChange={(event) => {
            terms.setAmountText(event.target.value);
            clearError("amount");
          }}
          className={FORM_INPUT_CLASS}
        />
        <p id={id("quote")} className="text-xs text-zinc-600 dark:text-zinc-400">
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
              onClick={() => terms.setAmountText(null)}
              className="mt-1 font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
            >
              Usar la cotización
            </button>
          </InlineNotice>
        )}
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Cómo llegó el dinero" htmlFor={id("method")}>
          <select
            id={id("method")}
            className={SELECT_CLASS}
            value={form.method}
            disabled={disabled}
            onChange={(event) => terms.setMethod(event.target.value as ManualPaymentMethod)}
          >
            {PAYMENT_METHODS.map((value) => (
              <option key={value} value={value}>
                {paymentMethodLabel(value)}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Fecha del pago" htmlFor={id("paid-at")} error={errors.paidAt} errorId={id("paid-at-error")}>
          <Input
            id={id("paid-at")}
            type="date"
            value={form.paidAt}
            max={toDateInputValue(now)}
            disabled={disabled}
            aria-invalid={errors.paidAt ? true : undefined}
            aria-describedby={[paidAtHint ? id("paid-at-hint") : null, errors.paidAt ? id("paid-at-error") : null].filter(Boolean).join(" ") || undefined}
            onChange={(event) => {
              terms.setPaidAt(event.target.value);
              clearError("paidAt");
            }}
            className={DATE_INPUT_CLASS}
          />
          {paidAtHint && (
            <p id={id("paid-at-hint")} className="text-xs text-zinc-500 dark:text-zinc-400">
              {paidAtHint}
            </p>
          )}
        </FormField>
      </div>

      <FormField label="Referencia (opcional)" htmlFor={id("reference")} error={errors.reference} errorId={id("reference-error")}>
        <Input
          id={id("reference")}
          value={form.reference}
          maxLength={PAYMENT_REFERENCE_MAX_LENGTH}
          autoComplete="off"
          disabled={disabled}
          placeholder="Ej.: número de operación de la transferencia"
          aria-invalid={errors.reference ? true : undefined}
          aria-describedby={[id("reference-hint"), errors.reference ? id("reference-error") : null].filter(Boolean).join(" ")}
          onChange={(event) => {
            terms.setReference(event.target.value);
            clearError("reference");
          }}
          className={FORM_INPUT_CLASS}
        />
        <p id={id("reference-hint")} className="text-xs text-zinc-500 dark:text-zinc-400">
          Los administradores del restaurante la ven en su historial de facturación, y el dueño la lee en el email que le avisa del pago.
        </p>
      </FormField>

      <FormField label="Notas internas (opcional)" htmlFor={id("notes")} error={errors.notes} errorId={id("notes-error")}>
        <Textarea
          id={id("notes")}
          value={form.notes}
          maxLength={PAYMENT_NOTES_MAX_LENGTH}
          rows={2}
          disabled={disabled}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={[id("notes-hint"), errors.notes ? id("notes-error") : null].filter(Boolean).join(" ")}
          onChange={(event) => {
            terms.setNotes(event.target.value);
            clearError("notes");
          }}
          className={FORM_INPUT_CLASS}
        />
        <p id={id("notes-hint")} className="text-xs text-zinc-500 dark:text-zinc-400">
          Solo las ve el equipo de OrderNow: el restaurante NO las ve.
        </p>
      </FormField>
    </>
  );
}
