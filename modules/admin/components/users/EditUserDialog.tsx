"use client";

import { useEffect } from "react";
import { MailWarning } from "lucide-react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { FormDialog } from "@/components/common/FormDialog";
import { FormField } from "@/components/common/FormField";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { InlineNotice } from "@/components/common/InlineNotice";
import { StatusPill } from "@/components/common/StatusPill";
import { updateUserService } from "../../services/userService";
import type { AdminUser } from "../../types/user";
import { editUserSchema, type EditUserFormValues } from "../../validations/userValidation";

interface EditUserDialogProps {
  /** The user being edited. Keep the last one while the dialog fades out. */
  user: AdminUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const toFormValues = (user: AdminUser | null): EditUserFormValues => ({
  email: user?.email ?? "",
  firstName: user?.firstName ?? "",
  lastName: user?.lastName ?? "",
  phoneNumber: user?.phoneNumber ?? "",
});

export function EditUserDialog({ user, open, onOpenChange, onSuccess }: EditUserDialogProps) {
  const form = useForm<EditUserFormValues>({
    resolver: yupResolver(editUserSchema),
    defaultValues: toFormValues(user),
  });
  const { register, handleSubmit, reset, watch, formState: { errors } } = form;

  // useForm reads `defaultValues` once and reset() with no arguments goes back to them, so a form
  // built from the first user would show stale values after a save or for another user. Reset with
  // the current user every time the dialog opens or switches user (not on every refetch of the same
  // user: that would wipe what is being typed).
  useEffect(() => {
    if (open) reset(toFormValues(user));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id, reset]);

  // The backend answers a failure with its own message and the axios interceptor toasts it.
  const updateUser = useMutation({ mutationFn: updateUserService });

  const typedEmail = (watch("email") ?? "").trim();
  const emailChanged = Boolean(user) && typedEmail !== "" && typedEmail !== user?.email && !errors.email;

  const onSubmit = handleSubmit(async (values) => {
    if (!user) return;
    try {
      // PUT /users/{id} ignores `roles`, so they are not sent. An empty phone clears it (null).
      await updateUser.mutateAsync({
        id: user.id,
        firstName: values.firstName,
        lastName: values.lastName,
        phoneNumber: values.phoneNumber === "" ? null : values.phoneNumber,
        ...(values.email !== user.email ? { email: values.email } : {}),
      });
    } catch {
      return;
    }
    toast.success("Usuario actualizado");
    onOpenChange(false);
    onSuccess();
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Editar usuario"
      description={user ? `Datos de ${user.firstName} ${user.lastName}.` : undefined}
      onSubmit={onSubmit}
      submitLabel="Guardar cambios"
      isSubmitting={updateUser.isPending}
    >
      <FormField label="Email" htmlFor="edit-user-email" error={errors.email?.message} errorId="edit-user-email-error">
        <Input
          id="edit-user-email"
          type="text"
          inputMode="email"
          autoComplete="off"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "edit-user-email-error" : undefined}
          className={FORM_INPUT_CLASS}
          {...register("email")}
        />
      </FormField>

      {emailChanged && (
        <InlineNotice tone="warning" icon={MailWarning}>
          Al cambiar el email, la cuenta queda sin verificar: el usuario tendrá que verificar la nueva dirección
          antes de volver a iniciar sesión.
        </InlineNotice>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Nombre" htmlFor="edit-user-first-name" error={errors.firstName?.message} errorId="edit-user-first-name-error">
          <Input
            id="edit-user-first-name"
            autoComplete="off"
            aria-invalid={Boolean(errors.firstName)}
            aria-describedby={errors.firstName ? "edit-user-first-name-error" : undefined}
            className={FORM_INPUT_CLASS}
            {...register("firstName")}
          />
        </FormField>
        <FormField label="Apellido" htmlFor="edit-user-last-name" error={errors.lastName?.message} errorId="edit-user-last-name-error">
          <Input
            id="edit-user-last-name"
            autoComplete="off"
            aria-invalid={Boolean(errors.lastName)}
            aria-describedby={errors.lastName ? "edit-user-last-name-error" : undefined}
            className={FORM_INPUT_CLASS}
            {...register("lastName")}
          />
        </FormField>
      </div>

      <FormField label="Teléfono (opcional)" htmlFor="edit-user-phone" error={errors.phoneNumber?.message} errorId="edit-user-phone-error">
        <Input
          id="edit-user-phone"
          type="tel"
          autoComplete="off"
          placeholder="+54 11 5555-1234"
          aria-invalid={Boolean(errors.phoneNumber)}
          aria-describedby={errors.phoneNumber ? "edit-user-phone-error" : undefined}
          className={FORM_INPUT_CLASS}
          {...register("phoneNumber")}
        />
      </FormField>

      {user && user.roles.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Roles</p>
          <div className="flex flex-wrap gap-2">
            {user.roles.map((role) => (
              <StatusPill key={role.id} tone="neutral">
                {role.name}
              </StatusPill>
            ))}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Los roles no se pueden cambiar desde aquí: el backend ignora ese campo al editar un usuario. El rol del personal (mozo, cajero, cocina, repartidor) se cambia desde la tabla.
          </p>
        </div>
      )}
    </FormDialog>
  );
}
