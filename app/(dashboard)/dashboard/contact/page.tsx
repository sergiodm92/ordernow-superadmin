"use client";

import { Contact } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { ContactInfoCard } from "@/modules/admin/components/platform/ContactInfoCard";

export default function ContactPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Datos de contacto"
        subtitle="Cómo se llega a OrderNow: email, teléfono, WhatsApp y oficina, tal como los muestran las páginas públicas."
        icon={Contact}
      />
      <ContactInfoCard />
    </div>
  );
}
