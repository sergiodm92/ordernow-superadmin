"use client";

import type { AdminUser } from "../../types/user";
import { isOwnerOnly } from "../../utils/ownerRoles";
import { ChangeOwnerRoleDialog } from "./ChangeOwnerRoleDialog";
import { ChangeStaffRoleDialog } from "./ChangeStaffRoleDialog";

interface ChangeRoleDialogProps {
  /** The account being changed (staff or owner). Keep the last one while the dialog fades out. */
  user: AdminUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * "Cambiar rol" for whichever account the table picked: an owner (`ROLE_ADMIN` / `ROLE_MULTI_ADMIN`
 * alone) gets the owner dialog, every other account the staff one. The two change the role through
 * different endpoints and offer different roles, but they look and behave alike.
 */
export function ChangeRoleDialog({ user, open, onOpenChange }: ChangeRoleDialogProps) {
  return user && isOwnerOnly(user) ? (
    <ChangeOwnerRoleDialog user={user} open={open} onOpenChange={onOpenChange} />
  ) : (
    <ChangeStaffRoleDialog user={user} open={open} onOpenChange={onOpenChange} />
  );
}
