"use client";

import type { UseFormReturn } from "react-hook-form";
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
import { Switch } from "@/components/ui/switch";
import { FORM_INPUT_CLASS, SWITCH_ROW_CLASS } from "@/components/common/formStyles";
import {
  NO_SUPPORT,
  PRICING_FEATURES,
  SUPPORT_CHOICES,
  type SupportChoice,
  pricingFeatureLabel,
} from "../../utils/planContent";
import type { PlanFormValues } from "../../validations/planValidation";
import { ArsPriceField } from "./PlanArsPriceField";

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

/** Las casillas de lo que dice la página de precios que tiene el plan. */
function PricingFeaturesField({ form }: { form: UseFormReturn<PlanFormValues> }) {
  return (
    <FormField
      control={form.control}
      name="pricingFeatures"
      render={({ field }) => (
        <FormItem>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium leading-none">Qué incluye (lo que dice la página de precios)</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {PRICING_FEATURES.map((feature) => {
                const id = `pricing-feature-${feature}`;
                const checked = field.value.includes(feature);
                return (
                  <div
                    key={feature}
                    className="flex items-center gap-2 rounded-lg border border-zinc-200/60 p-3 dark:border-white/10"
                  >
                    <Checkbox
                      id={id}
                      checked={checked}
                      onCheckedChange={(next) =>
                        field.onChange(next ? [...field.value, feature] : field.value.filter((item) => item !== feature))
                      }
                    />
                    <label htmlFor={id} className="cursor-pointer text-sm leading-snug">
                      {pricingFeatureLabel(feature)}
                    </label>
                  </div>
                );
              })}
            </div>
            <FormDescription>
              Es lo que se anuncia: no activa ni bloquea nada. Lo que el plan permite de verdad lo definen los
              límites y los módulos.
            </FormDescription>
          </fieldset>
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
export function PlanPricingSection({ form }: { form: UseFormReturn<PlanFormValues> }) {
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

      <PricingFeaturesField form={form} />
      <SupportFields form={form} />

      <ArsPriceField
        control={form.control}
        name="deliveryAddonPriceArs"
        label="Precio del delivery como extra (ARS por mes)"
        emptyMeans="el delivery no se vende como extra"
        placeholder="No se vende como extra"
        help="Si lo cargás, la página de precios ofrece el delivery como un extra a este precio en vez de decir si el plan lo incluye. Todavía no se cobra aparte: el módulo sigue dependiendo del interruptor Delivery del plan."
      />
    </div>
  );
}
