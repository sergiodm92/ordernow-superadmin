"use client";

import { useEffect } from "react";
import { Loader2, Percent } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { useBillingTerms, useUpdateBillingTerms } from "../../hooks/usePlatformSettings";
import type { BillingTerms } from "../../types/platformSettings";
import { DISCOUNTED_TERM_MONTHS, termExample, termLabel } from "../../utils/billingTerms";
import {
  type BillingTermsFormValues,
  TERM_FIELDS,
  billingTermsSchema,
  buildBillingTermsPayload,
  getBillingTermsDefaults,
  getTermDiscountError,
  parseTermDiscountInput,
} from "../../validations/billingTermsValidation";

const HELP =
  "Es el descuento sobre el precio mensual por pagar el período de una vez. 0 = ese período no se ofrece con descuento. Lo ven la página de precios y el monto a transferir de los restaurantes; los pagos ya registrados no cambian.";

/** Los tres campos, ya con lo que guardó el backend. Se monta recién cuando llegó, así no pisa lo que se escribe. */
function BillingTermsForm({ terms }: { terms: BillingTerms }) {
  const save = useUpdateBillingTerms();
  const form = useForm<BillingTermsFormValues>({
    resolver: zodResolver(billingTermsSchema),
    defaultValues: getBillingTermsDefaults(terms),
  });
  const values = useWatch({ control: form.control });

  // Lo guardado cambió (este guardado u otro): el formulario pasa a ser lo guardado y deja de estar "sucio".
  useEffect(() => {
    form.reset(getBillingTermsDefaults(terms));
  }, [terms, form]);

  const onSubmit = async (data: BillingTermsFormValues) => {
    try {
      await save.mutateAsync(buildBillingTermsPayload(data));
    } catch {
      // El interceptor ya avisó el motivo: el formulario queda como está para corregirlo y reenviarlo.
    }
  };

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          {DISCOUNTED_TERM_MONTHS.map((months) => {
            const name = TERM_FIELDS[months];
            const typed = values[name] ?? "";
            const example = getTermDiscountError(typed) ? null : termExample(months, parseTermDiscountInput(typed));
            return (
              <FormField
                key={months}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{`${termLabel(months)} (%)`}</FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        className={FORM_INPUT_CLASS}
                        {...field}
                      />
                    </FormControl>
                    {example && <FormDescription>{example}</FormDescription>}
                    <FormMessage />
                  </FormItem>
                )}
              />
            );
          })}
        </div>
        <Button type="submit" variant="brand" disabled={!form.formState.isDirty || save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {save.isPending ? "Guardando..." : "Guardar descuentos"}
        </Button>
      </form>
    </Form>
  );
}

/** "Descuentos por pagar varios meses": el porcentaje que se descuenta de 3, 6 y 12 meses pagados juntos. */
export function BillingTermsCard() {
  const { data, isLoading, isError, refetch } = useBillingTerms();

  return (
    <GlassCard>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-zinc-900 dark:text-white">
          <Percent className="h-5 w-5 text-brand" aria-hidden="true" />
          Descuentos por pagar varios meses
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">{HELP}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div role="status" aria-label="Cargando los descuentos" className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : isError || !data ? (
          <ErrorState message="No se pudieron cargar los descuentos." onRetry={() => refetch()} />
        ) : (
          <BillingTermsForm terms={data} />
        )}
      </CardContent>
    </GlassCard>
  );
}
