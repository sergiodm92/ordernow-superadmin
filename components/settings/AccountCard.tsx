"use client";

import { UserCircle } from "lucide-react";
import { GlassCard } from "@/components/common/GlassCard";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { USER_ROLE_LABEL, getUserDisplayName } from "@/components/layouts/sidebarProfile";
import { useAuthStore } from "@/modules/auth/store/auth";

/** Who is logged in: read only (the account's data is not edited from the panel). */
export function AccountCard() {
  const user = useAuthStore((state) => state.user);

  const rows = [
    { label: "Nombre", value: getUserDisplayName(user) },
    { label: "Correo", value: user?.email ?? "—" },
    { label: "Rol", value: USER_ROLE_LABEL },
  ];

  return (
    <GlassCard>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-zinc-900 dark:text-white">
          <UserCircle className="h-5 w-5 text-brand" aria-hidden="true" />
          Mi cuenta
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">
          La cuenta con la que iniciaste sesión.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-3">
          {rows.map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{label}</dt>
              <dd className="mt-1 truncate text-sm font-medium text-zinc-900 dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </GlassCard>
  );
}
