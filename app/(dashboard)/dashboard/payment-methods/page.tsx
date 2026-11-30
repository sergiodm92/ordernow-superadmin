"use client";

import { CreditCard } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { GlassCard } from "@/components/common/GlassCard";
import { PageHeader } from "@/components/common/PageHeader";

export default function PaymentMethodsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Métodos de pago"
        subtitle="Cómo cobra cada establecimiento a sus clientes."
        icon={CreditCard}
      />
      <GlassCard>
        <EmptyState
          icon={CreditCard}
          title="Próximamente"
          message="Los métodos de pago se administran en cada establecimiento y todavía no hay una vista de toda la plataforma."
        />
      </GlassCard>
    </div>
  );
}
