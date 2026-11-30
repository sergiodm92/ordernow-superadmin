"use client";

import { useState } from "react";
import axios from "axios";
import { AlertTriangle, Check, Copy, KeyRound, Loader2, Plus } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormField } from "@/components/common/FormField";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { InlineNotice } from "@/components/common/InlineNotice";
import { cn } from "@/lib/utils";
import { createUserService } from "../../services/userService";
import type { Role } from "../../types/role";
import { generateTemporaryPassword } from "../../utils/temporaryPassword";
import { createUserSchema, type CreateUserFormValues } from "../../validations/userValidation";

interface CreateUserDialogProps {
  roles: Role[];
  onUserCreated: () => void;
}

/** What the admin hands to the new user. Lives only in this component's state: it is shown once. */
interface CreatedAccount {
  name: string;
  email: string;
  temporaryPassword: string;
}

const EMPTY_VALUES: CreateUserFormValues = { email: "", firstName: "", lastName: "", phoneNumber: "", roles: [] };

export function CreateUserDialog({ roles, onUserCreated }: CreateUserDialogProps) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const [copied, setCopied] = useState(false);
  // The request got no answer (timeout, connection cut): the account may exist anyway.
  const [unconfirmed, setUnconfirmed] = useState(false);

  const form = useForm<CreateUserFormValues>({
    resolver: yupResolver(createUserSchema),
    defaultValues: EMPTY_VALUES,
  });
  const { register, handleSubmit, control, reset, formState: { errors } } = form;

  // The backend answers a failure with its own message and the axios interceptor toasts it.
  const createUser = useMutation({ mutationFn: createUserService });

  const close = () => {
    setOpen(false);
    setCreated(null);
    setCopied(false);
    setUnconfirmed(false);
    createUser.reset();
    reset(EMPTY_VALUES);
  };

  const handleOpenChange = (next: boolean) => {
    if (createUser.isPending) return;
    if (next) setOpen(true);
    else close();
  };

  const onSubmit = handleSubmit(async (values) => {
    // POST /auth/register has no "send an invite" flow: the admin picks the password. It is generated
    // here (a new one for every attempt), sent once and shown once, never stored.
    const temporaryPassword = generateTemporaryPassword();
    try {
      await createUser.mutateAsync({
        email: values.email,
        firstName: values.firstName,
        lastName: values.lastName,
        roles: values.roles,
        password: temporaryPassword,
        ...(values.phoneNumber ? { phoneNumber: values.phoneNumber } : {}),
      });
    } catch (error) {
      // The form stays open; the interceptor already toasted the failure. Without any response the
      // backend may have created the user while the answer (and the password) got lost: a blind
      // retry would only come back as "email already in use", so the admin is told to check first.
      setUnconfirmed(axios.isAxiosError(error) && !error.response);
      return;
    }
    setUnconfirmed(false);
    setCreated({ name: `${values.firstName} ${values.lastName}`, email: values.email, temporaryPassword });
    toast.success("Usuario creado");
    onUserCreated();
  });

  const copyPassword = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.temporaryPassword);
      setCopied(true);
      toast.success("Contraseña copiada");
    } catch {
      toast.error("No se pudo copiar. Selecciona la contraseña y cópiala a mano.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="brand">
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          Nuevo usuario
        </Button>
      </DialogTrigger>
      <DialogContent
        className="sm:max-w-lg"
        // The temporary password is shown once: a stray click outside or Escape must not throw it away.
        onInteractOutside={created ? (event) => event.preventDefault() : undefined}
        onEscapeKeyDown={created ? (event) => event.preventDefault() : undefined}
      >
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>Usuario creado</DialogTitle>
              <DialogDescription>
                La cuenta de {created.name} está lista. Entrégale estos datos de acceso.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Email</p>
                <p className="break-all text-sm text-zinc-600 dark:text-zinc-400">{created.email}</p>
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Contraseña temporal</p>
                <div className="flex items-center gap-2">
                  <code
                    className="flex-1 select-all break-all rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-sm text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-100"
                  >
                    {created.temporaryPassword}
                  </code>
                  <Button type="button" variant="outline" onClick={copyPassword} aria-label="Copiar contraseña">
                    {copied ? (
                      <Check className="mr-2 h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
                    )}
                    {copied ? "Copiada" : "Copiar"}
                  </Button>
                </div>
              </div>

              <InlineNotice tone="warning" icon={KeyRound} role="alert">
                Esta contraseña no se volverá a mostrar. Cópiala ahora, entrégala por un canal seguro y pídele al
                usuario que la cambie al ingresar. Su email queda sin verificar: tiene que verificarlo antes de
                poder iniciar sesión.
              </InlineNotice>
            </div>

            <DialogFooter>
              <Button type="button" variant="brand" onClick={close}>
                Listo
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Nuevo usuario</DialogTitle>
              <DialogDescription>
                Se crea la cuenta con una contraseña temporal que verás una sola vez al terminar.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <FormField label="Email" htmlFor="create-user-email" error={errors.email?.message} errorId="create-user-email-error">
                <Input
                  id="create-user-email"
                  type="email"
                  autoComplete="off"
                  placeholder="nombre@ejemplo.com"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "create-user-email-error" : undefined}
                  className={FORM_INPUT_CLASS}
                  {...register("email")}
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Nombre" htmlFor="create-user-first-name" error={errors.firstName?.message} errorId="create-user-first-name-error">
                  <Input
                    id="create-user-first-name"
                    autoComplete="off"
                    aria-invalid={Boolean(errors.firstName)}
                    aria-describedby={errors.firstName ? "create-user-first-name-error" : undefined}
                    className={FORM_INPUT_CLASS}
                    {...register("firstName")}
                  />
                </FormField>
                <FormField label="Apellido" htmlFor="create-user-last-name" error={errors.lastName?.message} errorId="create-user-last-name-error">
                  <Input
                    id="create-user-last-name"
                    autoComplete="off"
                    aria-invalid={Boolean(errors.lastName)}
                    aria-describedby={errors.lastName ? "create-user-last-name-error" : undefined}
                    className={FORM_INPUT_CLASS}
                    {...register("lastName")}
                  />
                </FormField>
              </div>

              <FormField label="Teléfono (opcional)" htmlFor="create-user-phone" error={errors.phoneNumber?.message} errorId="create-user-phone-error">
                <Input
                  id="create-user-phone"
                  type="tel"
                  autoComplete="off"
                  placeholder="+54 11 5555-1234"
                  aria-invalid={Boolean(errors.phoneNumber)}
                  aria-describedby={errors.phoneNumber ? "create-user-phone-error" : undefined}
                  className={FORM_INPUT_CLASS}
                  {...register("phoneNumber")}
                />
              </FormField>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Roles</legend>
                <Controller
                  control={control}
                  name="roles"
                  render={({ field }) => (
                    <div
                      className={cn(
                        "max-h-48 space-y-2 overflow-y-auto rounded-lg border p-3",
                        errors.roles ? "border-red-500" : "border-zinc-200/60 dark:border-white/10"
                      )}
                    >
                      {roles.length === 0 && (
                        <p className="text-sm text-zinc-500 dark:text-zinc-400">No hay roles cargados.</p>
                      )}
                      {roles.map((role) => {
                        const id = `create-user-role-${role.name}`;
                        const checked = field.value.includes(role.name);
                        return (
                          <div key={role.name} className="flex items-center gap-2">
                            <Checkbox
                              id={id}
                              checked={checked}
                              onCheckedChange={(next) =>
                                field.onChange(
                                  next === true
                                    ? [...field.value, role.name]
                                    : field.value.filter((name) => name !== role.name)
                                )
                              }
                            />
                            <Label htmlFor={id} className="cursor-pointer">
                              {role.name}
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                  )}
                />
                {errors.roles && (
                  <p role="alert" className="text-sm text-red-500">
                    {errors.roles.message}
                  </p>
                )}
              </fieldset>

              {unconfirmed && (
                <InlineNotice tone="warning" icon={AlertTriangle} role="alert">
                  No pudimos confirmar si el usuario se creó: el servidor no respondió a tiempo. Antes de volver a
                  intentarlo, revisa la lista de usuarios; si ya aparece, no lo crees de nuevo.
                </InlineNotice>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" disabled={createUser.isPending} onClick={close}>
                  Cancelar
                </Button>
                <Button type="submit" variant="brand" disabled={createUser.isPending}>
                  {createUser.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                  Crear usuario
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default CreateUserDialog;
