"use client";

import { useState, type FormEvent } from "react";
import { Gift, Percent } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { FormField } from "@/components/common/FormField";
import { InlineNotice } from "@/components/common/InlineNotice";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { usePlans } from "@/modules/admin/hooks/usePlans";
import { useCreateGrants, useEstablishmentsBilling } from "../hooks/useBilling";
import { PendingCancellationNotice } from "./PendingCancellationNotice";
import type { BillablePlanType, SubscriptionGrantType } from "../types/billing";
import { billingErrorMessage } from "../utils/billingErrors";
import { BILLABLE_PLAN_TYPES, grantTypeLabel, planTypeLabel } from "../utils/billingLabels";
import {
  MAX_GRANT_ESTABLISHMENTS,
  MAX_GRANT_MONTHS,
  MAX_GRANT_PERCENT,
  MIN_GRANT_MONTHS,
  MIN_GRANT_PERCENT,
  toCreateGrantsBody,
  validateCreateGrant,
  type CreateGrantErrors,
  type CreateGrantForm,
  type GrantEndMode,
} from "../validations/grantValidation";
import { EstablishmentMultiSelect } from "./EstablishmentMultiSelect";
import { establishmentLabel, useEstablishmentOptions } from "./EstablishmentPicker";
import { DATE_INPUT_CLASS, FORM_INPUT_CLASS, SELECT_CLASS } from "./formClasses";
import { ReasonField } from "./ReasonField";

const TYPE_LABEL_ID = "create-grant-type-label";

const TYPE_OPTIONS: { value: SubscriptionGrantType; help: string; icon: typeof Gift }[] = [
  { value: "FREE_PERIOD", help: "El restaurante tiene un plan gratis durante el período, como si lo pagara.", icon: Gift },
  {
    value: "PERCENT_DISCOUNT",
    help: "Un porcentaje menos sobre lo que se le cobra. No le da acceso a un plan por sí solo: tiene que pagar el resto.",
    icon: Percent,
  },
];

const END_MODE_OPTIONS: { value: GrantEndMode; label: string }[] = [
  { value: "months", label: "Por una cantidad de meses" },
  { value: "date", label: "Hasta una fecha" },
];

const emptyForm = (establishmentIds: number[]): CreateGrantForm => ({
  establishmentIds,
  type: "FREE_PERIOD",
  planType: "",
  percent: "",
  startsAt: "",
  endMode: "months",
  months: "3",
  endsAt: "",
  reason: "",
});

interface CreateGrantDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Restaurants already chosen (the shortcut of a restaurant's page). The admin can add or remove. */
  initialEstablishmentIds?: number[];
}

/**
 * "Nueva bonificación": gives one or several restaurants (up to 50, all or none) a free plan for a while or a
 * percent off, for a number of months or until a date. The reason is read by the restaurant's administrators.
 */
export function CreateGrantDialog({ open, onOpenChange, initialEstablishmentIds }: CreateGrantDialogProps) {
  // null = not touched yet: follows `initialEstablishmentIds`.
  const [chosenIds, setChosenIds] = useState<number[] | null>(null);
  const [form, setForm] = useState<CreateGrantForm>(() => emptyForm([]));
  const [errors, setErrors] = useState<CreateGrantErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const createGrants = useCreateGrants();

  const establishmentIds = chosenIds ?? initialEstablishmentIds ?? [];
  // Only the ACTIVE plans can be given (the same source and rule as `ChangePlanDialog`): the backend answers 400 to an
  // inactive one, and the LIGHT plan is seeded inactive. While the list loads nothing is offered; if it cannot be loaded
  // every paid plan is, and the backend has the last word (its refusal is worded in `billingErrors`).
  const { plans, isError: plansFailed } = usePlans({ enabled: open });
  const grantablePlanTypes = plansFailed
    ? BILLABLE_PLAN_TYPES
    : BILLABLE_PLAN_TYPES.filter((planType) => plans.some((plan) => plan.planType === planType && plan.active !== false));
  const { options } = useEstablishmentOptions(open);
  const names = new Map(options.map((establishment) => [Number(establishment.id), establishmentLabel(establishment)]));
  // The chosen restaurants whose cancellation is pending: a free period that covers past its end takes it back
  const pendingCancellations = useEstablishmentsBilling(establishmentIds, open).flatMap((billing) =>
    billing.cancellation
      ? [
          {
            establishmentId: Number(billing.establishmentId),
            name: establishmentIds.length > 1 ? (names.get(Number(billing.establishmentId)) ?? billing.establishmentName) : undefined,
            endsAt: billing.cancellation.endsAt,
          },
        ]
      : []
  );

  const set = <K extends keyof CreateGrantForm>(key: K, value: CreateGrantForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const reset = () => {
    setChosenIds(null);
    setForm(emptyForm([]));
    setErrors({});
    setSubmitError(null);
  };

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) reset();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const now = new Date();
    const current: CreateGrantForm = { ...form, establishmentIds };
    const found = validateCreateGrant(current, now);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitError(null);
    try {
      const created = await createGrants.mutateAsync(toCreateGrantsBody(current, now));
      toast.success(created.length === 1 ? "Bonificación creada" : `Bonificación creada para ${created.length} restaurantes`);
      handleOpenChange(false);
    } catch (error) {
      // The overlap and provider refusals are worded here, naming the restaurant; any other failure was toasted.
      setSubmitError(billingErrorMessage(error, { establishmentNames: names }) ?? null);
    }
  };

  const isPercent = form.type === "PERCENT_DISCOUNT";
  const busy = createGrants.isPending;

  return (
    <FormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Nueva bonificación"
      description="Da meses gratis o un descuento a uno o más restaurantes. Una bonificación no se edita: para cambiarla se revoca y se crea otra."
      onSubmit={handleSubmit}
      submitLabel="Crear bonificación"
      isSubmitting={busy}
      noValidate
      className="sm:max-w-xl"
    >
      <FormField label="Restaurantes" htmlFor="create-grant-establishments" error={errors.establishmentIds} errorId="create-grant-establishments-error">
        <EstablishmentMultiSelect
          id="create-grant-establishments"
          value={establishmentIds}
          max={MAX_GRANT_ESTABLISHMENTS}
          disabled={busy}
          aria-invalid={errors.establishmentIds ? true : undefined}
          aria-describedby={errors.establishmentIds ? "create-grant-establishments-error" : undefined}
          onChange={(ids) => {
            setChosenIds(ids);
            setErrors((currentErrors) => ({ ...currentErrors, establishmentIds: undefined }));
          }}
        />
        {establishmentIds.length > 1 && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Todas con las mismas condiciones. Si una no se puede, no se crea ninguna.</p>
        )}
      </FormField>

      <PendingCancellationNotice cancellations={pendingCancellations} />

      <FormField label="Tipo de bonificación" labelId={TYPE_LABEL_ID}>
        <RadioGroup
          value={form.type}
          onValueChange={(value) => set("type", value as SubscriptionGrantType)}
          disabled={busy}
          aria-labelledby={TYPE_LABEL_ID}
        >
          {TYPE_OPTIONS.map(({ value, help, icon: Icon }) => {
            const selected = form.type === value;
            const labelId = `create-grant-type-${value}-label`;
            const helpId = `create-grant-type-${value}-help`;
            return (
              <RadioGroupItem
                key={value}
                value={value}
                aria-labelledby={labelId}
                aria-describedby={helpId}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border p-3 transition-colors",
                  selected ? "border-brand bg-brand/10" : "border-zinc-200 hover:bg-zinc-50 dark:border-white/10 dark:hover:bg-white/5"
                )}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                    selected
                      ? "bg-brand/15 text-brand-dark dark:text-brand-lighter"
                      : "bg-zinc-100 text-zinc-500 dark:bg-white/5 dark:text-zinc-400"
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span id={labelId} className="block text-sm font-medium text-zinc-900 dark:text-white">
                    {grantTypeLabel(value)}
                  </span>
                  <span id={helpId} className="block text-xs text-zinc-600 dark:text-zinc-400">
                    {help}
                  </span>
                </span>
              </RadioGroupItem>
            );
          })}
        </RadioGroup>
      </FormField>

      {isPercent ? (
        <FormField label="Porcentaje de descuento" htmlFor="create-grant-percent" error={errors.percent} errorId="create-grant-percent-error">
          <Input
            id="create-grant-percent"
            type="number"
            inputMode="numeric"
            min={MIN_GRANT_PERCENT}
            max={MAX_GRANT_PERCENT}
            step={1}
            value={form.percent}
            disabled={busy}
            placeholder="Ej.: 50"
            aria-invalid={errors.percent ? true : undefined}
            aria-describedby={["create-grant-percent-hint", errors.percent ? "create-grant-percent-error" : null].filter(Boolean).join(" ")}
            onChange={(event) => set("percent", event.target.value)}
            className={FORM_INPUT_CLASS}
          />
          <p id="create-grant-percent-hint" className="text-xs text-zinc-500 dark:text-zinc-400">
            De {MIN_GRANT_PERCENT} a {MAX_GRANT_PERCENT} %. Un 100 % es «Meses gratis»: elige ese tipo.
          </p>
        </FormField>
      ) : (
        <FormField label="Plan que se regala" htmlFor="create-grant-plan" error={errors.planType} errorId="create-grant-plan-error">
          <select
            id="create-grant-plan"
            className={SELECT_CLASS}
            value={form.planType}
            disabled={busy}
            aria-invalid={errors.planType ? true : undefined}
            aria-describedby={errors.planType ? "create-grant-plan-error" : undefined}
            onChange={(event) => set("planType", event.target.value as BillablePlanType | "")}
          >
            <option value="">Elige un plan</option>
            {grantablePlanTypes.map((planType) => (
              <option key={planType} value={planType}>
                {planTypeLabel(planType)}
              </option>
            ))}
          </select>
        </FormField>
      )}

      <FormField label="Empieza el (opcional)" htmlFor="create-grant-starts" error={errors.startsAt} errorId="create-grant-starts-error">
        <Input
          id="create-grant-starts"
          type="date"
          value={form.startsAt}
          disabled={busy}
          aria-invalid={errors.startsAt ? true : undefined}
          aria-describedby={["create-grant-starts-hint", errors.startsAt ? "create-grant-starts-error" : null].filter(Boolean).join(" ")}
          onChange={(event) => set("startsAt", event.target.value)}
          className={DATE_INPUT_CLASS}
        />
        <p id="create-grant-starts-hint" className="text-xs text-zinc-500 dark:text-zinc-400">
          Si lo dejas vacío, empieza ahora. Una fecha futura la deja programada.
        </p>
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Dura" htmlFor="create-grant-end-mode">
          <select
            id="create-grant-end-mode"
            className={SELECT_CLASS}
            value={form.endMode}
            disabled={busy}
            onChange={(event) => set("endMode", event.target.value as GrantEndMode)}
          >
            {END_MODE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>

        {form.endMode === "months" ? (
          <FormField label="Meses" htmlFor="create-grant-months" error={errors.months} errorId="create-grant-months-error">
            <Input
              id="create-grant-months"
              type="number"
              inputMode="numeric"
              min={MIN_GRANT_MONTHS}
              max={MAX_GRANT_MONTHS}
              step={1}
              value={form.months}
              disabled={busy}
              aria-invalid={errors.months ? true : undefined}
              aria-describedby={errors.months ? "create-grant-months-error" : undefined}
              onChange={(event) => set("months", event.target.value)}
              className={FORM_INPUT_CLASS}
            />
          </FormField>
        ) : (
          <FormField label="Último día que vale" htmlFor="create-grant-ends" error={errors.endsAt} errorId="create-grant-ends-error">
            <Input
              id="create-grant-ends"
              type="date"
              value={form.endsAt}
              disabled={busy}
              aria-invalid={errors.endsAt ? true : undefined}
              aria-describedby={errors.endsAt ? "create-grant-ends-error" : undefined}
              onChange={(event) => set("endsAt", event.target.value)}
              className={DATE_INPUT_CLASS}
            />
          </FormField>
        )}
      </div>

      <ReasonField
        id="create-grant-reason"
        label="Motivo"
        value={form.reason}
        onChange={(value) => set("reason", value)}
        error={errors.reason}
        disabled={busy}
        placeholder="Ej.: Socio de lanzamiento: tres meses de regalo"
        hint="El administrador del local ve este motivo en su sección de facturación: escríbelo pensando en él."
      />

      {submitError && (
        <InlineNotice tone="warning" role="alert">
          {submitError}
        </InlineNotice>
      )}
    </FormDialog>
  );
}
