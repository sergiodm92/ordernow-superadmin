"use client";

import { useState } from "react";
import { Crown, ListChecks, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ErrorState } from "@/components/common/ErrorState";
import { GlassCard } from "@/components/common/GlassCard";
import { InlineNotice } from "@/components/common/InlineNotice";
import { PageHeader } from "@/components/common/PageHeader";
import { BillingTermsCard } from "@/modules/admin/components/plans/BillingTermsCard";
import { PlanDialog } from "@/modules/admin/components/plans/PlanDialog";
import { PlansTable } from "@/modules/admin/components/plans/PlansTable";
import { PricingFeaturesDialog } from "@/modules/admin/components/plans/PricingFeaturesDialog";
import { usePlans } from "@/modules/admin/hooks/usePlans";
import type { Plan, UpdatePlanPayload } from "@/modules/admin/types/plan";

export default function PlansPage() {
  const { plans, isLoading, isError, refetch, createPlan, updatePlan, deletePlan } = usePlans();
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);

  // The last plan picked is kept while the confirmation fades out, so its text does not blank mid-animation.
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Plan | null>(null);

  const handleUpdatePlan = async (payload: UpdatePlanPayload) => {
    if (!editingPlan) return;
    // The payload is what the form built: it never carries `planType` (immutable after creation, the
    // backend answers 400) and it carries `active`, so the "Activo" switch really changes the plan.
    await updatePlan.mutateAsync({ id: editingPlan.id, ...payload });
  };

  const handleRequestDelete = (planId: number) => {
    setToDelete(plans.find((plan) => plan.id === planId) ?? null);
    setDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deletePlan.mutateAsync(toDelete.id);
    } catch {
      return; // the hook already toasted the reason: the dialog stays open
    }
    setDeleteOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Planes"
        subtitle="Los planes de suscripción: precios, límites, módulos incluidos, lo que dice la página de precios y si se pueden contratar."
        icon={Crown}
        actions={
          <>
            <PricingFeaturesDialog
              trigger={
                <Button variant="outline">
                  <ListChecks className="mr-2 h-4 w-4" aria-hidden="true" />
                  Funciones de la página de precios
                </Button>
              }
            />
            <PlanDialog
              plans={plans}
              title="Nuevo plan"
              onSubmit={async (payload) => {
                await createPlan.mutateAsync(payload);
              }}
              trigger={
                <Button variant="brand">
                  <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                  Nuevo plan
                </Button>
              }
            />
          </>
        }
      />

      <GlassCard>
        <CardContent className="p-6">
          {isError ? (
            <ErrorState message="No se pudieron cargar los planes." onRetry={() => refetch()} />
          ) : (
            <PlansTable plans={plans} isLoading={isLoading} onEdit={setEditingPlan} onDelete={handleRequestDelete} />
          )}
        </CardContent>
      </GlassCard>

      <BillingTermsCard />

      {editingPlan && (
        <PlanDialog
          plans={plans}
          plan={editingPlan}
          title="Editar plan"
          onSubmit={handleUpdatePlan}
          onClose={() => setEditingPlan(null)}
          trigger={null}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar plan"
        description={`Se eliminará el plan ${toDelete?.displayName ?? ""} de forma permanente. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        destructive
        isLoading={deletePlan.isPending}
        onConfirm={handleConfirmDelete}
      >
        <InlineNotice tone="warning">
          El backend no elimina un plan que alguna suscripción o intento de pago todavía use. Para sacarlo del
          catálogo sin borrarlo, edítalo y apaga el interruptor «Activo». Un plan eliminado no vuelve solo: el servidor
          solo crea los planes de fábrica cuando la base está vacía.
        </InlineNotice>
      </ConfirmDialog>
    </div>
  );
}
