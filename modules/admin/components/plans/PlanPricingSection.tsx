"use client";

import { useId } from "react";
import type { UseFormReturn } from "react-hook-form";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ErrorState } from "@/components/common/ErrorState";
import { FORM_INPUT_CLASS, SWITCH_ROW_CLASS } from "@/components/common/formStyles";
import { usePricingFeatures } from "../../hooks/usePlatformSettings";
import type { Plan } from "../../types/plan";
import { NO_SUPPORT, SUPPORT_CHOICES, type SupportChoice } from "../../utils/planContent";
import type { PlanFormValues } from "../../validations/planValidation";
import { ArsPriceField } from "./PlanArsPriceField";
import { PricingFeaturesDialog } from "./PricingFeaturesDialog";

const SUPPORT_HELP =
  "Todo plan con soporte incluye el chat 24/7 y el asistente con IA; lo que cambia es el acompañamiento de la puesta en marcha. Sin soporte, el plan no tiene ni el chat.";

/** Un interruptor con su título y su explicación a la izquierda. */
function SwitchRow({
  form,
  name,
  label,
  help,
}: {
  form: UseFormReturn<PlanFormValues>;
  name: "recommended" | "sellable";
  label: string;
  help: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={SWITCH_ROW_CLASS}>
          <div className="space-y-0.5">
            <FormLabel>{label}</FormLabel>
            <div className="text-sm text-muted-foreground">{help}</div>
          </div>
          <FormControl>
            <Switch checked={field.value} onCheckedChange={field.onChange} />
          </FormControl>
        </FormItem>
      )}
    />
  );
}

/** What happens to the list of functions while the catalog cannot be read: it is saved without touching it. */
const unreadCatalogNote = (isEditing: boolean) =>
  isEditing
    ? "Mientras no se pueda leer, el plan se guarda sin cambiar su lista de funciones."
    : "Mientras no se pueda leer, el plan se crea con todas las funciones.";

/** Says which lines are not offered because a plan below already lists them, and what is left to tick. */
function inheritedNote(lowerPlans: readonly Plan[], inherited: number, left: number): string {
  const names = lowerPlans.map((plan) => plan.displayName).join(", ");
  const lines = inherited === 1 ? "1 función" : `${inherited} funciones`;
  const verb = inherited === 1 ? "ya la incluye" : "ya las incluyen";
  const rest = left === 0 ? " No queda ninguna por sumar." : "";
  return `Se ocultan ${lines} que ${verb} los planes de abajo (${names}): este plan las hereda.${rest}`;
}

/**
 * The boxes for what the pricing page says the plan has: one per function of the catalog (the catalog is
 * editable and is managed from the "Administrar funciones" button, right here). The field value is the
 * ticked codes. Each plan shows everything the plans below it list plus its own lines, so the lines those
 * plans already list are not offered here (they are inherited): only what the plan can still add.
 */
function PricingFeaturesField({
  form,
  isEditing,
  coveredCodes,
  lowerPlans,
}: {
  form: UseFormReturn<PlanFormValues>;
  isEditing: boolean;
  coveredCodes: ReadonlySet<string>;
  lowerPlans: readonly Plan[];
}) {
  const titleId = useId();
  const { data: catalog, isLoading, isError, refetch } = usePricingFeatures();
  const offered = catalog?.filter(({ code }) => !coveredCodes.has(code)) ?? [];
  const inherited = (catalog?.length ?? 0) - offered.length;

  return (
    <FormField
      control={form.control}
      name="pricingFeatures"
      render={({ field }) => (
        <FormItem>
          <div role="group" aria-labelledby={titleId} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span id={titleId} className="text-sm font-medium leading-none">
                Qué incluye (lo que dice la página de precios)
              </span>
              <PricingFeaturesDialog
                trigger={
                  <Button type="button" variant="outline" size="sm">
                    <Settings2 className="mr-2 h-4 w-4" aria-hidden="true" />
                    Administrar funciones
                  </Button>
                }
              />
            </div>
            {isLoading ? (
              <div role="status" aria-label="Cargando las funciones" className="grid gap-2 sm:grid-cols-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : isError || !catalog ? (
              <div className="space-y-1">
                <ErrorState
                  size="card"
                  message="No se pudieron cargar las funciones de la página de precios."
                  onRetry={() => refetch()}
                />
                <p className="text-xs text-muted-foreground">{unreadCatalogNote(isEditing)}</p>
              </div>
            ) : catalog.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Todavía no hay funciones en la lista. Agregalas con «Administrar funciones».
              </p>
            ) : (
              <>
                {inherited > 0 && (
                  <p className="text-sm text-muted-foreground" data-testid="inherited-features-note">
                    {inheritedNote(lowerPlans, inherited, offered.length)}
                  </p>
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                  {offered.map(({ code, labelEs, labelEn }) => {
                    const id = `pricing-feature-${code}`;
                    return (
                      <div
                        key={code}
                        className="flex items-center gap-2 rounded-lg border border-zinc-200/60 p-3 dark:border-white/10"
                      >
                        <Checkbox
                          id={id}
                          aria-describedby={`${id}-en`}
                          checked={field.value.includes(code)}
                          onCheckedChange={(next) =>
                            field.onChange(
                              next ? [...field.value, code] : field.value.filter((item) => item !== code)
                            )
                          }
                        />
                        <div className="min-w-0 leading-snug">
                          <label htmlFor={id} className="cursor-pointer text-sm">
                            {labelEs}
                          </label>
                          <p id={`${id}-en`} lang="en" className="text-xs text-muted-foreground">
                            {labelEn}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            <FormDescription>
              Es lo que se anuncia: no activa ni bloquea nada. Lo que el plan permite de verdad lo definen los
              límites y los módulos. La página de precios muestra cada plan como «Todo lo del plan anterior, más:» y
              las funciones que tildes acá.
            </FormDescription>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** El nivel de soporte y, si hay soporte, el canal directo por WhatsApp. */
function SupportFields({ form }: { form: UseFormReturn<PlanFormValues> }) {
  const hasSupport = form.watch("supportOnboarding") !== NO_SUPPORT;

  const changeSupport = (choice: SupportChoice, onChange: (value: SupportChoice) => void) => {
    onChange(choice);
    // El canal de WhatsApp es parte del soporte: sin soporte queda destildado (el backend responde 400 si no).
    if (choice === NO_SUPPORT) form.setValue("supportWhatsapp", false);
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        control={form.control}
        name="supportOnboarding"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Soporte</FormLabel>
            <Select value={field.value} onValueChange={(choice) => changeSupport(choice as SupportChoice, field.onChange)}>
              <FormControl>
                <SelectTrigger className={FORM_INPUT_CLASS}>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {SUPPORT_CHOICES.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormDescription>{SUPPORT_HELP}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="supportWhatsapp"
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center gap-2 pt-1 sm:pt-7">
              <FormControl>
                <Checkbox checked={hasSupport && field.value} disabled={!hasSupport} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="cursor-pointer">Canal directo por WhatsApp</FormLabel>
            </div>
            <FormDescription>
              {hasSupport ? "Se suma al soporte del plan." : "Necesita que el plan tenga soporte."}
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}

/** "Página de precios": lo que anuncia la página pública de este plan. Nada de esto activa ni bloquea funciones. */
export function PlanPricingSection({
  form,
  isEditing,
  coveredCodes,
  lowerPlans,
}: {
  form: UseFormReturn<PlanFormValues>;
  isEditing: boolean;
  coveredCodes: ReadonlySet<string>;
  lowerPlans: readonly Plan[];
}) {
  return (
    <div className="space-y-4">
      <h4 className="text-sm font-medium text-zinc-900 dark:text-white">Página de precios</h4>

      <SwitchRow
        form={form}
        name="recommended"
        label="Recomendado"
        help="Se marca con «Recomendado» en la página de precios. Hay uno solo: si lo activás acá, se lo saca al plan que lo tenía."
      />
      <SwitchRow
        form={form}
        name="sellable"
        label="Se vende"
        help="Si lo apagás, el plan deja de ofrecerse en la página de precios y al elegir plan. Los restaurantes que ya lo tienen lo conservan y se les siguen registrando pagos."
      />

      <PricingFeaturesField form={form} isEditing={isEditing} coveredCodes={coveredCodes} lowerPlans={lowerPlans} />
      <SupportFields form={form} />

      <div className="grid gap-4 sm:grid-cols-2">
        <ArsPriceField
          control={form.control}
          name="deliveryAddonPriceArs"
          label="Precio de la app de repartidores como extra (ARS por mes)"
          emptyMeans="la app de repartidores no se vende como extra"
          placeholder="No se vende como extra"
          help="Si lo cargás, la página de precios ofrece la app de repartidores como un extra a este precio. Todavía no se cobra aparte: el módulo sigue dependiendo del interruptor Delivery del plan."
        />
        <ArsPriceField
          control={form.control}
          name="invoicingAddonPriceArs"
          label="Precio de la facturación electrónica como extra (ARS por mes)"
          emptyMeans="la facturación electrónica no se vende como extra"
          placeholder="No se vende como extra"
          help="Si lo cargás, la página de precios ofrece la facturación electrónica como un extra a este precio. Todavía no se cobra aparte: un superadmin la activa restaurante por restaurante."
        />
      </div>
    </div>
  );
}
