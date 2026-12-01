"use client";

import { Pencil, Shield, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { AdminUser } from "../../types/user";
import { roleChangeBlockedReason } from "../../utils/staffRoles";

interface UserRolesProps {
  user: AdminUser;
  /** Id of the logged-in user: nobody changes their own role. */
  currentUserId?: string | null;
  onChangeRole: (user: AdminUser) => void;
}

const levelChip = (level: number | null | undefined) =>
  level != null && (
    <span className="ml-1 flex items-center">
      <Shield className="h-3 w-3" aria-hidden="true" />
      {level}
    </span>
  );

/**
 * The roles of a user as pills. The pills of a staff or owner account (not the logged-in one) are buttons
 * that open the role dialog; every other account keeps plain pills with a tooltip that says why they do not.
 */
export function UserRoles({ user, currentUserId, onChangeRole }: UserRolesProps) {
  const blockedReason = roleChangeBlockedReason(user, currentUserId);
  const name = `${user.firstName} ${user.lastName}`.trim();

  return (
    <div className="flex flex-wrap gap-1.5">
      {user.roles.map((role) => (
        <div key={`${user.id}-${role.id}`} className="flex items-center gap-1">
          {role.isDefault && <Star className="h-4 w-4 text-brand-secondary" aria-label="Rol por defecto" />}
          {blockedReason === null ? (
            <button
              type="button"
              onClick={() => onChangeRole(user)}
              aria-label={user.roles.length > 1 ? `Cambiar rol de ${name} (${role.name})` : `Cambiar rol de ${name}`}
              title="Cambiar rol"
              className="group inline-flex cursor-pointer items-center gap-1 rounded-full border border-zinc-300 bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground transition-colors hover:border-brand/40 hover:bg-brand/10 hover:text-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 dark:border-white/15 dark:hover:border-brand/40 dark:hover:text-brand-lighter"
            >
              {role.name}
              {levelChip(role.level)}
              <Pencil className="ml-0.5 h-3 w-3 opacity-60 transition-opacity group-hover:opacity-100" aria-hidden="true" />
            </button>
          ) : (
            <Badge variant="secondary" className="flex items-center gap-1" title={blockedReason}>
              {role.name}
              {levelChip(role.level)}
            </Badge>
          )}
        </div>
      ))}
    </div>
  );
}
