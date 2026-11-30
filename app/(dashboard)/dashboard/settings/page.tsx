"use client";

import { Settings } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { AccountCard } from "@/components/settings/AccountCard";
import { AppearanceCard } from "@/components/settings/AppearanceCard";
import { ChangePasswordWith2FAForm } from "@/modules/auth/components/ChangePasswordWith2FAForm";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Configuración"
        subtitle="Tu cuenta, la apariencia del panel y tu contraseña."
        icon={Settings}
      />
      <div className="grid gap-6">
        <AccountCard />
        <AppearanceCard />
        <ChangePasswordWith2FAForm />
      </div>
    </div>
  );
}
