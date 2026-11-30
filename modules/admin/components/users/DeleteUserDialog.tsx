"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { InlineNotice } from "@/components/common/InlineNotice";
import { deleteUserService } from "../../services/userService";
import type { AdminUser } from "../../types/user";

interface DeleteUserDialogProps {
  /** The user to delete. Keep the last one while the dialog fades out. */
  user: AdminUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  /** How many establishments the user owns: the backend refuses to delete an owner until they are gone. */
  ownedEstablishments?: number;
}

export function DeleteUserDialog({ user, open, onOpenChange, onSuccess, ownedEstablishments = 0 }: DeleteUserDialogProps) {
  // The backend answers a failure with its own message (an owner, a plan still being billed...) and
  // the axios interceptor toasts it: the dialog just stays open.
  const deleteUser = useMutation({ mutationFn: deleteUserService });

  const name = user ? `${user.firstName} ${user.lastName}`.trim() : "";

  const handleConfirm = async () => {
    if (!user) return;
    try {
      await deleteUser.mutateAsync(user.id);
    } catch {
      return;
    }
    toast.success(`Usuario ${name} eliminado`);
    onOpenChange(false);
    onSuccess();
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Eliminar usuario"
      description={`Se eliminará la cuenta de ${name} junto con sus roles, sesiones, notificaciones y suscripción. Esta acción no se puede deshacer.`}
      confirmLabel="Eliminar"
      destructive
      isLoading={deleteUser.isPending}
      onConfirm={handleConfirm}
    >
      {ownedEstablishments > 0 && (
        <InlineNotice tone="warning" role="alert">
          {name} es dueño de {ownedEstablishments} {ownedEstablishments === 1 ? "establecimiento" : "establecimientos"}.
          El backend no deja eliminar a un dueño: elimina primero sus establecimientos.
        </InlineNotice>
      )}
    </ConfirmDialog>
  );
}
