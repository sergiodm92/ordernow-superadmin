"use client";

import type { Control } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { formatArsPrice } from "../../utils/formatPrice";
import {
  type PlanFormValues,
  getArsPriceError,
  parseArsPriceInput,
} from "../../validations/planValidation";

export type ArsPriceFieldName =
  | "monthlyPriceArs"
  | "yearlyPriceArs"
  | "deliveryAddonPriceArs"
  | "invoicingAddonPriceArs";

interface ArsPriceFieldProps {
  control: Control<PlanFormValues>;
  name: ArsPriceFieldName;
  label: string;
  /** What an empty field means, after "Vacío =". Default: sin precio. */
  emptyMeans?: string;
  /** What the empty field shows. Default: "Sin precio". */
  placeholder?: string;
  /** An extra sentence under the field. */
  help?: string;
}

/**
 * Precio en pesos enteros; vacío = sin precio. Es un campo de texto y no de número a propósito: un
 * `type="number"` lee "50.000" como 50 (el punto como decimal) y se guardaría un precio mil veces
 * menor. Aquí solo se aceptan dígitos y, debajo, se lee en voz alta cómo se va a guardar.
 */
export function ArsPriceField({
  control,
  name,
  label,
  emptyMeans = "sin precio",
  placeholder = "Sin precio",
  help,
}: ArsPriceFieldProps) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const price = parseArsPriceInput(field.value);
        const savedAs = price !== null && !getArsPriceError(field.value) ? formatArsPrice(price) : null;
        return (
          <FormItem>
            <FormLabel>{label}</FormLabel>
            <FormControl>
              <Input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder={placeholder}
                className={FORM_INPUT_CLASS}
                {...field}
              />
            </FormControl>
            <FormDescription>
              Solo números, sin puntos ni comas (ej. 49900). Vacío = {emptyMeans}.
              {help && <span className="block">{help}</span>}
              {savedAs && (
                <span className="block font-medium text-zinc-900 dark:text-white">Se guardará como {savedAs}</span>
              )}
            </FormDescription>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}
