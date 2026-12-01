"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Building2, Info, Store, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/common/FormDialog";
import { InlineNotice } from "@/components/common/InlineNotice";
import { useEstablishmentsOverview } from "../../hooks/useEstablishmentsOverview";
import { useUpdateOwnerRole } from "../../hooks/useUsers";
import type { OwnerRole } from "../../services/userService";
import type { AdminUser } from "../../types/user";
import { getApiErrorCode, getApiErrorContext, getApiErrorStatus } from "../../utils/apiError";
import { OWNER_ROLE_OPTIONS, countOwnedEstablishments, isOwnerRole, ownerRoleLabel } from "../../utils/ownerRoles";
import { RoleChangeTarget } from "./RoleChangeTarget";
import { RoleOptionCards, type RoleCardOption } from "./RoleOptionCards";

const ROLE_ICONS: Record<OwnerRole, LucideIcon> = {
  ROLE_ADMIN: Store,
  ROLE_MULTI_ADMIN: Building2,
};

/** The backend's `code` of the 409 for a multi-admin that owns several establishments and goes down to admin. */
const SEVERAL_ESTABLISHMENTS_CODE = "OWNER_HAS_SEVERAL_ESTABLISHMENTS";

/** Why a multi-admin that owns `count` (more than one) establishments cannot become an admin: ownership cannot be transferred. */
const severalEstablishmentsReason = (count: number) =>
  `Este dueño tiene ${count} establecimientos; para bajarlo a Administrador primero tendría que quedar con uno solo.`;

/** Why the change failed, in words for the admin (the backend's own text is English and aimed at developers). */
const getChangeOwnerRoleErrorMessage = (error: unknown): string => {
  const status = getApiErrorStatus(error);

  if (status === 409 && getApiErrorCode(error) === SEVERAL_ESTABLISHMENTS_CODE) {
    const owned = getApiErrorContext(error)?.ownedEstablishments;
    return typeof owned === "number" && Number.isInteger(owned) && owned > 1
      ? severalEstablishmentsReason(owned)
      : "Este dueño tiene más de un establecimiento; para bajarlo a Administrador primero tendría que quedar con uno solo.";
  }

  switch (status) {
    case 403:
      return "No tienes permiso para cambiar este rol.";
    case 400:
      return "Solo se puede cambiar aquí el rol de las cuentas de dueños: Administrador o Multiadministrador.";
    case 404:
      return "Este usuario ya no existe. La lista se actualizó.";
    case undefined:
      return "No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.";
    default:
      return "No se pudo cambiar el rol. Intenta nuevamente.";
  }
};

interface ChangeOwnerRoleDialogProps {
  /** The owner account being changed. Keep the last one while the dialog fades out. */
  user: AdminUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * "Cambiar rol" of an owner account: `ROLE_ADMIN` (runs its restaurant) or `ROLE_MULTI_ADMIN` (runs
 * several). The role REPLACES the one the account has. A multi-admin that owns several establishments
 * cannot go down to admin, so that card is disabled using the count from the establishments overview;
 * while the overview is loading or failed nothing is blocked and the backend's 409 is the safety net.
 */
export function ChangeOwnerRoleDialog({ user, open, onOpenChange }: ChangeOwnerRoleDialogProps) {
  // null = the group was not touched: the role the account already has stays marked.
  const [choice, setChoice] = useState<OwnerRole | null>(null);
  const updateRole = useUpdateOwnerRole();
  const overview = useEstablishmentsOverview(open);

  // Every time the dialog opens (or switches user) it starts from the current role again.
  useEffect(() => {
    if (open) setChoice(null);
  }, [open, user?.id]);

  const roles = user?.roles ?? [];
  const current: OwnerRole | null = roles.length === 1 && isOwnerRole(roles[0].name) ? roles[0].name : null;

  const owned = user ? countOwnedEstablishments(overview.data, user.id) : undefined;
  const adminBlockedReason =
    current === "ROLE_MULTI_ADMIN" && owned !== undefined && owned > 1 ? severalEstablishmentsReason(owned) : undefined;

  const cards: readonly RoleCardOption<OwnerRole>[] = OWNER_ROLE_OPTIONS.map((option) => ({
    ...option,
    icon: ROLE_ICONS[option.value],
    disabledReason: option.value === "ROLE_ADMIN" ? adminBlockedReason : undefined,
  }));

  // A card that got blocked after it was picked (the overview refreshed after a 409) is not a choice any more.
  const chosen = choice !== null && !(choice === "ROLE_ADMIN" && adminBlockedReason) ? choice : null;
  const selected = chosen ?? current;
  const canSubmit = selected !== null && selected !== current;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !selected || !canSubmit) return;

    try {
      await updateRole.mutateAsync({ id: user.id, role: selected });
    } catch (error) {
      toast.error(getChangeOwnerRoleErrorMessage(error));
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
      {user && <RoleChangeTarget user={user} roleLabel={ownerRoleLabel} />}

      <RoleOptionCards
        idPrefix="change-owner-role"
        value={selected}
        onValueChange={setChoice}
        options={cards}
        disabled={updateRole.isPending}
      />

      <InlineNotice tone="info" icon={Info}>
        El cambio se aplica en la próxima solicitud de la cuenta. No modifica los establecimientos que tiene el dueño.
      </InlineNotice>
    </FormDialog>
  );
}
