"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Bike, ChefHat, ConciergeBell, Info, Wallet, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useUpdateStaffRole } from "../../hooks/useUsers";
import type { StaffRole } from "../../services/userService";
import type { AdminUser } from "../../types/user";
import { getApiErrorStatus } from "../../utils/apiError";
import { STAFF_ROLE_OPTIONS, isStaffRole, staffRoleLabel } from "../../utils/staffRoles";
import { RoleChangeTarget } from "./RoleChangeTarget";
import { RoleOptionCards, type RoleCardOption } from "./RoleOptionCards";

const ROLE_ICONS: Record<StaffRole, LucideIcon> = {
  ROLE_WAITER: ConciergeBell,
  ROLE_CASHIER: Wallet,
  ROLE_TICKET_HANDLER: ChefHat,
  ROLE_DELIVERY: Bike,
};

const ROLE_CARDS: readonly RoleCardOption<StaffRole>[] = STAFF_ROLE_OPTIONS.map((option) => ({
  ...option,
  icon: ROLE_ICONS[option.value],
}));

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

interface ChangeStaffRoleDialogProps {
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
export function ChangeStaffRoleDialog({ user, open, onOpenChange }: ChangeStaffRoleDialogProps) {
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
      {user && <RoleChangeTarget user={user} roleLabel={staffRoleLabel} />}

      <RoleOptionCards
        idPrefix="change-role"
        value={selected}
        onValueChange={setChoice}
        options={ROLE_CARDS}
        disabled={updateRole.isPending}
      />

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
