"use client";

import { BreakableEmail } from "@/components/common/BreakableEmail";
import { StatusPill } from "@/components/common/StatusPill";
import type { AdminUser } from "../../types/user";

interface RoleChangeTargetProps {
  user: AdminUser;
  /** What the panel calls a role (`ROLE_WAITER` is "Mozo"). */
  roleLabel: (roleName: string) => string;
}

/** Who the role dialog is about: name, email and the role (or roles) the account has now. */
export function RoleChangeTarget({ user, roleLabel }: RoleChangeTargetProps) {
  const name = `${user.firstName} ${user.lastName}`.trim();

  return (
    <div className="space-y-1 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
      <p className="text-sm font-medium text-zinc-900 dark:text-white">{name}</p>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        <BreakableEmail email={user.email} />
      </p>
      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-zinc-600 dark:text-zinc-400">
        <span>{user.roles.length > 1 ? "Roles actuales:" : "Rol actual:"}</span>
        {user.roles.map((role) => (
          <StatusPill key={role.id} tone="neutral">
            {roleLabel(role.name)}
          </StatusPill>
        ))}
      </div>
    </div>
  );
}
