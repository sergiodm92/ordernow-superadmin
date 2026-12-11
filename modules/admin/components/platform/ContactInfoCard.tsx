"use client";

import { useEffect } from "react";
import { Contact, Info, Loader2 } from "lucide-react";
import { type Control, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { useContactInfo, useUpdateContactInfo } from "../../hooks/usePlatformSettings";
import type { ContactInfo } from "../../types/platformSettings";
import { formatDateTime } from "../../utils/establishmentDetail";
import {
  type ContactFormValues,
  buildContactPayload,
  contactSchema,
  getContactFormDefaults,
} from "../../validations/contactValidation";

interface ContactFieldProps {
  control: Control<ContactFormValues>;
  name: keyof ContactFormValues;
  label: string;
  help: string;
  multiline?: boolean;
  placeholder?: string;
  inputMode?: "email" | "tel" | "numeric";
}

/** Un dato de contacto: su rótulo, el campo y una ayuda corta de cómo se escribe. */
function ContactField({ control, name, label, help, multiline, placeholder, inputMode }: ContactFieldProps) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            {multiline ? (
              <Textarea rows={3} placeholder={placeholder} className={FORM_INPUT_CLASS} {...field} />
            ) : (
              <Input
                type="text"
                inputMode={inputMode}
                autoComplete="off"
                placeholder={placeholder}
                className={FORM_INPUT_CLASS}
                {...field}
              />
            )}
          </FormControl>
          <FormDescription>{help}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** El formulario con lo guardado. Se monta recién cuando llegó, así no pisa lo que se escribe. */
function ContactForm({ info }: { info: ContactInfo }) {
  const save = useUpdateContactInfo();
  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: getContactFormDefaults(info),
  });

  // Lo guardado cambió (este guardado u otro): el formulario pasa a ser lo guardado y deja de estar "sucio".
  useEffect(() => {
    form.reset(getContactFormDefaults(info));
  }, [info, form]);

  const onSubmit = async (values: ContactFormValues) => {
    try {
      await save.mutateAsync(buildContactPayload(values, info));
    } catch {
      // El interceptor ya avisó el motivo: el formulario queda como está para corregirlo y reenviarlo.
    }
  };

  const { control } = form;
  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <InlineNotice tone="info" role="note" icon={Info}>
          Un campo vacío se borra: la página pública deja de mostrar esa fila.
        </InlineNotice>

        <div className="grid gap-4 sm:grid-cols-2">
          <ContactField
            control={control}
            name="email"
            label="Email"
            inputMode="email"
            placeholder="hola@ordernow.com"
            help="El que muestran la página de contacto y los textos legales."
          />
          <ContactField
            control={control}
            name="phone"
            label="Teléfono"
            inputMode="tel"
            placeholder="+54 11 5555-0100"
            help="Tal como se muestra, con espacios y signos."
          />
          <ContactField
            control={control}
            name="phoneHours"
            label="Horario del teléfono"
            placeholder="Lun-Vie 9:00 - 18:00"
            help="Cuándo se atiende. Vacío = la página dice su horario de siempre."
          />
          <ContactField
            control={control}
            name="whatsappDisplay"
            label="WhatsApp (cómo se muestra)"
            inputMode="tel"
            placeholder="+54 11 5555-0200"
            help="Tal como se muestra, con espacios y signos."
          />
          <ContactField
            control={control}
            name="whatsappNumber"
            label="WhatsApp (número para el link)"
            inputMode="numeric"
            placeholder="5491155550200"
            help="Solo dígitos, con el código de país. En Argentina: 549 + código de área + número, sin espacios ni signos."
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <ContactField
            control={control}
            name="officeAddressEs"
            label="Oficina en español"
            multiline
            placeholder={"Av. Corrientes 1234, Piso 8\nBuenos Aires, Argentina"}
            help="Un renglón por línea."
          />
          <ContactField
            control={control}
            name="officeAddressEn"
            label="Oficina en inglés"
            multiline
            placeholder={"Av. Corrientes 1234, Floor 8\nBuenos Aires, Argentina"}
            help="Un renglón por línea."
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="brand" disabled={!form.formState.isDirty || save.isPending}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {save.isPending ? "Guardando..." : "Guardar datos de contacto"}
          </Button>
          {info.updatedAt && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Última vez guardado: {formatDateTime(info.updatedAt)}</p>
          )}
        </div>
      </form>
    </Form>
  );
}

/** "Datos de contacto": cómo se llega a OrderNow, tal como lo muestran las páginas públicas. */
export function ContactInfoCard() {
  const { data, isLoading, isError, refetch } = useContactInfo();

  return (
    <GlassCard>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-zinc-900 dark:text-white">
          <Contact className="h-5 w-5 text-brand" aria-hidden="true" />
          Cómo contactar a OrderNow
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">
          Lo muestran la página de contacto y los textos legales. Los cambios se ven al instante.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div role="status" aria-label="Cargando los datos de contacto" className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : isError || !data ? (
          <ErrorState message="No se pudieron cargar los datos de contacto." onRetry={() => refetch()} />
        ) : (
          <ContactForm info={data} />
        )}
      </CardContent>
    </GlassCard>
  );
}
