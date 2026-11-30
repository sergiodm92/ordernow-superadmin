"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useEffect } from "react";
import { FormDialog } from "@/components/common/FormDialog";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { IEstablishment } from "@/modules/admin/types/establishment";
import {
  ESTABLISHMENT_PHONE_ERROR,
  isValidEstablishmentPhone,
  sanitizeEstablishmentPhone,
} from "../../utils/phone";
import { OwnerPicker } from "./OwnerPicker";

// Lengths are the backend's (CreateEstablishmentDto): a longer value would only come back as a 400.
const establishmentFields = {
  name: z.string().trim().min(1, "El nombre es requerido").max(100, "Máximo 100 caracteres"),
  country: z.string().trim().min(1, "El país es requerido").max(50, "Máximo 50 caracteres"),
  state: z.string().trim().min(1, "El estado es requerido").max(50, "Máximo 50 caracteres"),
  city: z.string().trim().min(1, "La ciudad es requerida").max(50, "Máximo 50 caracteres"),
  address: z.string().trim().min(1, "La dirección es requerida").max(200, "Máximo 200 caracteres"),
  phone: z.string().trim().min(1, "El teléfono es requerido").refine(isValidEstablishmentPhone, ESTABLISHMENT_PHONE_ERROR),
  email: z.string().trim().email("El email debe ser válido").max(254, "Máximo 254 caracteres"),
};

// The owner is chosen once, on create. On edit the picker is disabled and the backend answers '' for an
// establishment without an owner, so requiring it there would make such an establishment uneditable.
const createSchema = z.object({
  ...establishmentFields,
  userOwnerId: z.string().min(1, "El propietario es requerido"),
});
const editSchema = z.object({ ...establishmentFields, userOwnerId: z.string() });

type EstablishmentFormValues = z.infer<typeof createSchema>;

interface EstablishmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Receives the values with the phone already sanitized. Reject to keep the dialog open. */
  onSubmit: (data: EstablishmentFormValues) => void | Promise<void>;
  establishment?: IEstablishment;
  mode: "create" | "edit";
}

const toFormValues = (source?: IEstablishment): EstablishmentFormValues => ({
  name: source?.name ?? "",
  country: source?.country ?? "",
  state: source?.state ?? "",
  city: source?.city ?? "",
  address: source?.address ?? "",
  phone: source?.phone ?? "",
  email: source?.email ?? "",
  userOwnerId: source?.userOwnerId ?? "",
});

export function EstablishmentDialog({ open, onOpenChange, onSubmit, establishment, mode }: EstablishmentDialogProps) {
  const form = useForm<EstablishmentFormValues>({
    resolver: zodResolver(mode === "create" ? createSchema : editSchema),
    defaultValues: toFormValues(establishment),
  });

  // useForm only reads defaultValues on the first render, and the page keeps this dialog mounted
  // with no establishment. Without a reset, opening "Editar" shows the empty create form.
  useEffect(() => {
    if (open) {
      form.reset(toFormValues(mode === "edit" ? establishment : undefined));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, establishment, form.reset]);

  // A phone created with spaces or parentheses would be rejected by the update endpoint, so it is
  // normalized here before it leaves the form (the schema already checked the normalized value).
  const submit = form.handleSubmit(async (values) => {
    await onSubmit({ ...values, phone: sanitizeEstablishmentPhone(values.phone) });
  });

  return (
    <Form {...form}>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title={mode === "create" ? "Nuevo establecimiento" : "Editar establecimiento"}
        description={
          mode === "create"
            ? "Completa los campos para crear un nuevo establecimiento."
            : "Modifica los campos para actualizar el establecimiento."
        }
        onSubmit={submit}
        submitLabel={mode === "create" ? "Crear" : "Actualizar"}
        isSubmitting={form.formState.isSubmitting}
      >
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nombre</FormLabel>
              <FormControl>
                <Input placeholder="Nombre del establecimiento" className={FORM_INPUT_CLASS} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="country"
            render={({ field }) => (
              <FormItem>
                <FormLabel>País</FormLabel>
                <FormControl>
                  <Input placeholder="País" className={FORM_INPUT_CLASS} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="state"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Estado</FormLabel>
                <FormControl>
                  <Input placeholder="Estado" className={FORM_INPUT_CLASS} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="city"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Ciudad</FormLabel>
                <FormControl>
                  <Input placeholder="Ciudad" className={FORM_INPUT_CLASS} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="address"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Dirección</FormLabel>
                <FormControl>
                  <Input placeholder="Dirección" className={FORM_INPUT_CLASS} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Teléfono</FormLabel>
                <FormControl>
                  <Input placeholder="Teléfono" type="tel" className={FORM_INPUT_CLASS} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input placeholder="Email" type="text" inputMode="email" className={FORM_INPUT_CLASS} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="userOwnerId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Propietario</FormLabel>
              <FormControl>
                <OwnerPicker
                  value={field.value}
                  onChange={field.onChange}
                  // The update endpoint rejects userOwnerId, so the owner can only be chosen on create
                  disabled={mode === "edit"}
                />
              </FormControl>
              {mode === "edit" && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  El propietario no se puede cambiar una vez creado el establecimiento.
                </p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />
      </FormDialog>
    </Form>
  );
}
