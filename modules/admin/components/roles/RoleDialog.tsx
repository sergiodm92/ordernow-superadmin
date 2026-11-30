"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Shield, Star, TriangleAlert } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/common/ErrorState";
import { FormDialog } from "@/components/common/FormDialog";
import { FormField } from "@/components/common/FormField";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { InlineNotice } from "@/components/common/InlineNotice";
import { StatusPill } from "@/components/common/StatusPill";
import { usePermissions } from "../../hooks/usePermissions";
import type { Role } from "../../types/role";
import {
  DEFAULT_ROLE_LEVEL,
  MAX_ROLE_LEVEL,
  MIN_ROLE_LEVEL,
  type RoleFormValues,
  getRoleFormDefaults,
  getRoleFormSchema,
} from "../../validations/roleValidation";

interface RoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The role being edited; without it the dialog creates one. Keep the last one while the dialog fades out. */
  role?: Role | null;
  /** Saves the form. When it rejects the dialog stays open (the failure is already toasted). */
  onSubmit: (values: RoleFormValues) => Promise<void>;
}

export function RoleDialog({ open, onOpenChange, role, onSubmit }: RoleDialogProps) {
  const isEditing = Boolean(role);
  const schema = useMemo(() => getRoleFormSchema(isEditing ? "edit" : "create"), [isEditing]);
  const [searchTerm, setSearchTerm] = useState("");
  // The list is only needed while the dialog is open: the roles page does not ask for it just by being visited.
  const {
    permissions,
    isLoading: loadingPermissions,
    isError: permissionsFailed,
    refetch,
  } = usePermissions({ enabled: open });

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RoleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: getRoleFormDefaults(role),
  });

  // useForm reads `defaultValues` once: reset with the role being edited (or blank, to create)
  // every time the dialog opens or switches role.
  useEffect(() => {
    if (open) {
      reset(getRoleFormDefaults(role));
      setSearchTerm("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, role?.id, reset]);

  const sortedPermissions = useMemo(
    () => [...permissions].sort((a, b) => a.name.localeCompare(b.name)),
    [permissions]
  );
  const visiblePermissions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (term === "") return sortedPermissions;
    return sortedPermissions.filter(
      (permission) =>
        permission.name.toLowerCase().includes(term) || permission.description.toLowerCase().includes(term)
    );
  }, [sortedPermissions, searchTerm]);

  const typedName = watch("name").trim().toUpperCase();
  const renamed = isEditing && typedName !== "" && typedName !== role?.name;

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
      title={isEditing ? "Editar rol" : "Nuevo rol"}
      description={
        isEditing && role
          ? `Cambia el nombre, la descripción y los permisos de ${role.name}.`
          : "Un rol agrupa permisos y se le asigna a los usuarios."
      }
      onSubmit={submit}
      submitLabel={isEditing ? "Guardar cambios" : "Crear rol"}
      isSubmitting={isSubmitting}
      noValidate
      className="sm:max-w-2xl"
    >
      <FormField label="Nombre" htmlFor="role-name" error={errors.name?.message} errorId="role-name-error">
        <Input
          id="role-name"
          autoComplete="off"
          placeholder="ROLE_HOST"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "role-name-error" : "role-name-hint"}
          className={FORM_INPUT_CLASS}
          {...register("name")}
        />
        <p id="role-name-hint" className="text-xs text-zinc-500 dark:text-zinc-400">
          Empieza con <span className="font-mono">ROLE_</span> y se guarda en mayúsculas.
        </p>
      </FormField>

      {renamed && (
        <InlineNotice tone="warning" icon={TriangleAlert}>
          El backend busca algunos roles por su nombre (ROLE_ADMIN, ROLE_WAITER...): renombrar uno de ellos rompe lo
          que dependa de ese nombre.
        </InlineNotice>
      )}

      <FormField
        label="Descripción"
        htmlFor="role-description"
        error={errors.description?.message}
        errorId="role-description-error"
      >
        <Textarea
          id="role-description"
          rows={2}
          placeholder="Qué hace este rol"
          aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? "role-description-error" : undefined}
          className={`resize-none ${FORM_INPUT_CLASS}`}
          {...register("description")}
        />
      </FormField>

      {isEditing && role ? (
        <div className="space-y-2 rounded-lg border border-zinc-200/60 p-3 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="neutral" icon={Shield}>
              Nivel {role.level}
            </StatusPill>
            {role.isDefault ? (
              <StatusPill tone="info" icon={Star}>
                Rol por defecto
              </StatusPill>
            ) : (
              <StatusPill tone="neutral">No es el rol por defecto</StatusPill>
            )}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            El nivel y el rol por defecto se eligen al crear el rol y después no se pueden cambiar: el backend
            rechaza el cambio.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nivel" htmlFor="role-level" error={errors.level?.message} errorId="role-level-error">
            <Input
              id="role-level"
              type="number"
              inputMode="numeric"
              min={MIN_ROLE_LEVEL}
              max={MAX_ROLE_LEVEL}
              step={1}
              placeholder={String(DEFAULT_ROLE_LEVEL)}
              aria-invalid={Boolean(errors.level)}
              aria-describedby={errors.level ? "role-level-error" : "role-level-hint"}
              className={FORM_INPUT_CLASS}
              {...register("level", { valueAsNumber: true })}
            />
            <p id="role-level-hint" className="text-xs text-zinc-500 dark:text-zinc-400">
              1 es el máximo privilegio y {DEFAULT_ROLE_LEVEL} el mínimo. Es informativo: el backend autoriza por
              permisos, no por nivel.
            </p>
          </FormField>

          <Controller
            control={control}
            name="isDefault"
            render={({ field }) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/60 p-3 dark:border-white/10">
                  <Label htmlFor="role-default" className="text-sm font-medium">
                    Rol por defecto
                  </Label>
                  <Switch id="role-default" checked={field.value} onCheckedChange={field.onChange} />
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Informativo: el backend no hace nada con esta marca (solo ROLE_USER viene marcado).
                </p>
              </div>
            )}
          />
        </div>
      )}

      <Controller
        control={control}
        name="permissionIds"
        render={({ field }) => (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">Permisos</span>
              <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  {field.value.length} de {permissions.length} marcados
                </span>
                {field.value.length > 0 && (
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={() => field.onChange([])}>
                    Quitar todos
                  </Button>
                )}
              </div>
            </div>

            {isEditing && (
              <InlineNotice tone="info">
                Los permisos marcados reemplazan a los que tiene el rol: si no marcas ninguno, el rol queda sin
                permisos.
              </InlineNotice>
            )}

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 dark:text-zinc-400"
                aria-hidden="true"
              />
              <Input
                aria-label="Buscar permisos"
                placeholder="Buscar permisos..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className={`pl-9 ${FORM_INPUT_CLASS}`}
              />
            </div>

            <div className="max-h-60 space-y-1 overflow-y-auto rounded-lg border border-zinc-200/60 p-2 dark:border-white/10">
              {loadingPermissions ? (
                Array.from({ length: 4 }, (_, row) => <Skeleton key={row} className="h-9 w-full" />)
              ) : permissionsFailed ? (
                <ErrorState message="No se pudieron cargar los permisos." onRetry={() => refetch()} className="py-6" />
              ) : visiblePermissions.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  {permissions.length === 0
                    ? "Todavía no hay permisos creados."
                    : "Ningún permiso coincide con la búsqueda."}
                </p>
              ) : (
                visiblePermissions.map((permission) => {
                  const inputId = `role-permission-${permission.id}`;
                  return (
                    <div
                      key={permission.id}
                      className="flex items-start gap-3 rounded-md p-2 transition-colors duration-150 hover:bg-brand/5"
                    >
                      <Checkbox
                        id={inputId}
                        checked={field.value.includes(permission.id)}
                        onCheckedChange={(checked) =>
                          field.onChange(
                            checked === true
                              ? [...field.value, permission.id]
                              : field.value.filter((id) => id !== permission.id)
                          )
                        }
                        className="mt-0.5"
                      />
                      <label htmlFor={inputId} className="min-w-0 cursor-pointer text-sm leading-tight">
                        <span className="block break-all font-mono text-xs font-medium text-zinc-900 dark:text-white">
                          {permission.name}
                        </span>
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400">{permission.description}</span>
                      </label>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      />
    </FormDialog>
  );
}
