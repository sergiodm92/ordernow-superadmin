"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Bike, ChefHat, ConciergeBell, Info, Wallet, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { FormDialog } from "@/components/common/FormDialog";
import { FormField } from "@/components/common/FormField";
import { InlineNotice } from "@/components/common/InlineNotice";
import { StatusPill } from "@/components/common/StatusPill";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { useUpdateStaffRole } from "../../hooks/useUsers";
import type { StaffRole } from "../../services/userService";
import type { AdminUser } from "../../types/user";
import { getApiErrorStatus } from "../../utils/apiError";
import { STAFF_ROLE_OPTIONS, isStaffRole, staffRoleLabel } from "../../utils/staffRoles";

const ROLE_ICONS: Record<StaffRole, LucideIcon> = {
  ROLE_WAITER: ConciergeBell,
  ROLE_CASHIER: Wallet,
  ROLE_TICKET_HANDLER: ChefHat,
  ROLE_DELIVERY: Bike,
};

const ROLE_LABEL_ID = "change-role-label";

/** Why the change failed, in words for the admin (the backend's own text is English and aimed at developers). */
const getChangeRoleErrorMessage = (error: unknown): string => {
  switch (getApiErrorStatus(error)) {
    case 403:
      return "No tienes permiso para cambiar este rol.";
    case 400:
    case 409:
      return "Solo se puede cambiar el rol de las cuentas del personal: mozo, cajero, cocina o repartidor.";
    case 404:
      return "Este usuario ya no existe. La lista se actualizó.";
    case undefined:
      return "No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.";
    default:
      return "No se pudo cambiar el rol. Intenta nuevamente.";
  }
};

interface ChangeRoleDialogProps {
  /** The staff account being changed. Keep the last one while the dialog fades out. */
  user: AdminUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * "Cambiar rol" of a staff account (mozo, cajero, cocina, repartidor). The role REPLACES the ones the
 * account has, and the employee record moves to the position and department of the new role. The users
 * list is refreshed by the mutation, so the pill in the table shows the new role.
 */
export function ChangeRoleDialog({ user, open, onOpenChange }: ChangeRoleDialogProps) {
  // null = the group was not touched: the role the account already has stays marked.
  const [choice, setChoice] = useState<StaffRole | null>(null);
  const updateRole = useUpdateStaffRole();

  // Every time the dialog opens (or switches user) it starts from the current role again.
  useEffect(() => {
    if (open) setChoice(null);
  }, [open, user?.id]);

  const roles = user?.roles ?? [];
  // An account with a single staff role has a current role; with several there is none to preselect.
  const current: StaffRole | null = roles.length === 1 && isStaffRole(roles[0].name) ? roles[0].name : null;
  const selected = choice ?? current;
  const canSubmit = selected !== null && selected !== current;
  const name = user ? `${user.firstName} ${user.lastName}`.trim() : "";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !selected || !canSubmit) return;

    try {
      await updateRole.mutateAsync({ id: user.id, role: selected });
    } catch (error) {
      toast.error(getChangeRoleErrorMessage(error));
      // The user is gone: nothing left to change here (the list was refreshed with the failure).
      if (getApiErrorStatus(error) === 404) onOpenChange(false);
      return;
    }
    toast.success("Rol actualizado");
    onOpenChange(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Cambiar rol"
      description="El rol nuevo reemplaza al que tiene ahora."
      onSubmit={handleSubmit}
      submitLabel="Guardar rol"
      isSubmitting={updateRole.isPending}
      submitDisabled={!canSubmit}
    >
      {user && (
        <div className="space-y-1 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
          <p className="text-sm font-medium text-zinc-900 dark:text-white">{name}</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            <BreakableEmail email={user.email} />
          </p>
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-zinc-600 dark:text-zinc-400">
            <span>{roles.length > 1 ? "Roles actuales:" : "Rol actual:"}</span>
            {roles.map((role) => (
              <StatusPill key={role.id} tone="neutral">
                {staffRoleLabel(role.name)}
              </StatusPill>
            ))}
          </div>
        </div>
      )}

      <FormField label="Nuevo rol" labelId={ROLE_LABEL_ID}>
        <RadioGroup
          value={selected ?? ""}
          onValueChange={(value) => setChoice(value as StaffRole)}
          disabled={updateRole.isPending}
          aria-labelledby={ROLE_LABEL_ID}
        >
          {STAFF_ROLE_OPTIONS.map(({ value, label, description }) => {
            const Icon = ROLE_ICONS[value];
            const isSelected = selected === value;
            const labelId = `change-role-${value}-label`;
            const helpId = `change-role-${value}-help`;
            return (
              <RadioGroupItem
                key={value}
                value={value}
                aria-labelledby={labelId}
                aria-describedby={helpId}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border p-3 transition-colors",
                  isSelected
                    ? "border-brand bg-brand/10"
                    : "border-zinc-200 hover:bg-zinc-50 dark:border-white/10 dark:hover:bg-white/5"
                )}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                    isSelected
                      ? "bg-brand/15 text-brand-dark dark:text-brand-lighter"
                      : "bg-zinc-100 text-zinc-500 dark:bg-white/5 dark:text-zinc-400"
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span id={labelId} className="block text-sm font-medium text-zinc-900 dark:text-white">
                    {label}
                  </span>
                  <span id={helpId} className="block text-xs text-zinc-600 dark:text-zinc-400">
                    {description}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                    isSelected ? "border-brand bg-brand" : "border-zinc-300 dark:border-zinc-600"
                  )}
                >
                  {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-brand-foreground" />}
                </span>
              </RadioGroupItem>
            );
          })}
        </RadioGroup>
      </FormField>

      {roles.length > 1 && (
        <InlineNotice tone="warning">
          Esta cuenta tiene más de un rol: al guardar queda solo con el que elijas.
        </InlineNotice>
      )}

      <InlineNotice tone="info" icon={Info}>
        También cambia el puesto y el sector del empleado en su local.
      </InlineNotice>
    </FormDialog>
  );
}
