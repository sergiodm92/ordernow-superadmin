"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog } from "@/components/common/FormDialog";
import { FormField } from "@/components/common/FormField";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { InlineNotice } from "@/components/common/InlineNotice";
import type { PermissionDTO } from "../../types/permission";

const permissionSchema = z.object({
  name: z.string().trim().min(1, "El nombre es requerido"),
  description: z.string().trim().min(1, "La descripción es requerida"),
});

export type PermissionFormValues = z.infer<typeof permissionSchema>;

interface PermissionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The permission being edited; without it the dialog creates one. Keep the last one while the dialog fades out. */
  permission?: PermissionDTO | null;
  /** Saves the form. When it rejects the dialog stays open (the failure is already toasted). */
  onSubmit: (values: PermissionFormValues) => Promise<void>;
}

const toFormValues = (permission?: PermissionDTO | null): PermissionFormValues => ({
  name: permission?.name ?? "",
  description: permission?.description ?? "",
});

export function PermissionDialog({ open, onOpenChange, permission, onSubmit }: PermissionDialogProps) {
  const isEditing = Boolean(permission);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PermissionFormValues>({
    resolver: zodResolver(permissionSchema),
    defaultValues: toFormValues(permission),
  });

  // useForm reads `defaultValues` once: reset with the permission being edited (or blank, to create)
  // every time the dialog opens or switches permission.
  useEffect(() => {
    if (open) reset(toFormValues(permission));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, permission?.id, reset]);

  const renamed = isEditing && watch("name").trim() !== "" && watch("name").trim() !== permission?.name;

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch {
      return; // the failure is already toasted: stay open for a retry
    }
    onOpenChange(false);
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? "Editar permiso" : "Nuevo permiso"}
      description={
        isEditing
          ? "El cambio vale para todos los roles que otorgan este permiso."
          : "Un permiso es una acción que los roles pueden otorgar."
      }
      onSubmit={submit}
      submitLabel={isEditing ? "Guardar cambios" : "Crear permiso"}
      isSubmitting={isSubmitting}
      noValidate
    >
      <FormField label="Nombre" htmlFor="permission-name" error={errors.name?.message} errorId="permission-name-error">
        <Input
          id="permission-name"
          autoComplete="off"
          placeholder="recurso:acción (ej. report:export)"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "permission-name-error" : "permission-name-hint"}
          className={FORM_INPUT_CLASS}
          {...register("name")}
        />
        <p id="permission-name-hint" className="text-xs text-zinc-500 dark:text-zinc-400">
          Formato recomendado: <span className="font-mono">recurso:acción</span>. Solo los nombres que el código del
          backend revisa dan acceso a algo.
        </p>
      </FormField>

      {renamed && (
        <InlineNotice tone="warning" icon={TriangleAlert}>
          Renombrar un permiso que el backend ya revisa deja sin acceso a todas las rutas que lo exigen. Los roles que
          lo otorgan lo conservan con el nombre nuevo.
        </InlineNotice>
      )}

      <FormField
        label="Descripción"
        htmlFor="permission-description"
        error={errors.description?.message}
        errorId="permission-description-error"
      >
        <Textarea
          id="permission-description"
          rows={3}
          placeholder="Qué permite hacer"
          aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? "permission-description-error" : undefined}
          className={`resize-none ${FORM_INPUT_CLASS}`}
          {...register("description")}
        />
      </FormField>
    </FormDialog>
  );
}
