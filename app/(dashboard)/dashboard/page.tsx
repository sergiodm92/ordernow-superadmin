"use client";

import { Crown, Home, Info, Lock, Store, UserCircle, UserPlus, Users } from "lucide-react";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { QuickAccessCard } from "@/components/dashboard/QuickAccessCard";
import { useDashboardStats } from "@/modules/admin/hooks/useDashboardStats";

const formatCount = (value: number | undefined): string => (value ?? 0).toLocaleString("es-AR");

export default function DashboardPage() {
  const { users, establishments, employees, plans, roles, permissions } = useDashboardStats();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Inicio"
        subtitle="Un vistazo a lo que hay hoy en la plataforma."
        icon={Home}
      />

      <section aria-label="Totales de la plataforma" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          icon={Users}
          tone="brand"
          label="Usuarios"
          value={formatCount(users.data)}
          subtitle="Cuentas registradas"
          isLoading={users.isPending}
          isError={users.isError}
          onRetry={() => users.refetch()}
        />
        <StatCard
          icon={Store}
          tone="success"
          label="Establecimientos"
          value={formatCount(establishments.data)}
          subtitle="Locales en la plataforma"
          isLoading={establishments.isPending}
          isError={establishments.isError}
          onRetry={() => establishments.refetch()}
        />
        <StatCard
          icon={UserPlus}
          tone="accent"
          label="Empleados"
          value={formatCount(employees.data)}
          subtitle="Personal cargado en los locales"
          isLoading={employees.isPending}
          isError={employees.isError}
          onRetry={() => employees.refetch()}
        />
        <StatCard
          icon={Crown}
          tone="secondary"
          label="Planes"
          value={formatCount(plans.data?.total)}
          subtitle={plans.data ? `${formatCount(plans.data.active)} ${plans.data.active === 1 ? "activo" : "activos"}` : undefined}
          isLoading={plans.isPending}
          isError={plans.isError}
          onRetry={() => plans.refetch()}
        />
        <StatCard
          icon={UserCircle}
          tone="brand"
          label="Roles"
          value={formatCount(roles.data)}
          subtitle="Roles de acceso definidos"
          isLoading={roles.isPending}
          isError={roles.isError}
          onRetry={() => roles.refetch()}
        />
        <StatCard
          icon={Lock}
          tone="accent"
          label="Permisos"
          value={formatCount(permissions.data)}
          subtitle="Permisos asignables a roles"
          isLoading={permissions.isPending}
          isError={permissions.isError}
          onRetry={() => permissions.refetch()}
        />
      </section>

      <section aria-labelledby="quick-access-title" className="space-y-3">
        <h2 id="quick-access-title" className="text-sm font-semibold text-zinc-900 dark:text-white">
          Accesos rápidos
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <QuickAccessCard
            href="/dashboard/users"
            icon={Users}
            title="Usuarios"
            description="Crea, edita y cambia el plan de las cuentas"
          />
          <QuickAccessCard
            href="/dashboard/establishments"
            icon={Store}
            title="Establecimientos"
            description="Locales, dueños y datos de contacto"
          />
          <QuickAccessCard
            href="/dashboard/plans"
            icon={Crown}
            title="Planes"
            description="Límites y precios de cada plan"
          />
        </div>
      </section>

      <InlineNotice tone="info" icon={Info} role="note">
        Las métricas de ingresos y suscripciones de toda la plataforma todavía no están disponibles. Los totales de
        arriba salen de los listados de cada sección.
      </InlineNotice>
    </div>
  );
}
