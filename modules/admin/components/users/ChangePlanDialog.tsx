"use client";

import { useState } from "react";
import { Crown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FORM_INPUT_CLASS } from "@/components/common/formStyles";
import { InlineNotice } from "@/components/common/InlineNotice";
import { cn } from "@/lib/utils";
import { IUser } from "@/modules/auth/types/user";
import { useAssignPlan } from "../../hooks/useUserSubscriptions";
import type { Plan } from "../../types/plan";
import type { SubscriptionSummary } from "../../types/subscription";
import { mayStillBeBilledByProvider, providerLabel, statusLabel } from "../../utils/subscriptionLabels";

const formatLimit = (value: number) => (value === -1 ? "Ilimitado" : String(value));

/**
 * Qué hace la asignación con la facturación de los restaurantes del dueño (el backend la cuenta por restaurante):
 * - FREE no cubre a ninguno.
 * - Cambiar de nivel un plan pago ya asignado (sin proveedor) conserva el inicio del mes en curso: no suma días ni
 *   desbloquea restaurantes.
 * - Desde nada, FREE o un plan de un proveedor, empieza un mes nuevo desde ahora.
 */
const billingEffect = (selectedType: string, subscription?: SubscriptionSummary): string => {
  if (selectedType === "FREE") {
    return "Free no cubre a ningún restaurante: los que no tengan un pago o meses gratis vigentes quedan bloqueados o, si el servidor tiene activado el plan Free, pasan a ese plan.";
  }
  const assignedPaidPlan = !!subscription && !subscription.paymentProvider && subscription.plan.planType !== "FREE";
  if (assignedPaidPlan) {
    return "Ya tiene un plan asignado: cambiarlo conserva el mes en curso, no suma días ni desbloquea restaurantes. Para desbloquear uno, registra un pago, da meses gratis o confirma un comprobante.";
  }
  return "Cubre un mes desde ahora; después hay 5 días de gracia y los restaurantes que nada más cubra quedan bloqueados.";
};

interface ChangePlanDialogProps {
  user: Pick<IUser, "id" | "firstName" | "lastName">;
  /** Los planes que se pueden asignar (los activos). */
  plans: Plan[];
  /** La suscripción guardada del usuario; undefined = todavía no cargó, o tiene la FREE implícita. */
  subscription?: SubscriptionSummary;
}

export function ChangePlanDialog({ user, plans, subscription }: ChangePlanDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  // null = no tocó el selector: se muestra el plan que tiene. No se guarda como estado inicial
  // porque la suscripción puede llegar después de montar el diálogo.
  const [choice, setChoice] = useState<string | null>(null);
  const assign = useAssignPlan();

  const currentType = subscription?.plan.planType ?? "FREE";
  const selectedType = choice ?? currentType;
  const selectedPlan = plans.find((plan) => plan.planType === selectedType);
  const billed = mayStillBeBilledByProvider(subscription);
  const unchanged = selectedType === currentType && (subscription?.status ?? "ACTIVE") === "ACTIVE";
  const name = `${user.firstName} ${user.lastName}`.trim();

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (!open) setChoice(null);
  };

  const handleSubmit = () => {
    assign.mutate(
      { userId: user.id, planType: selectedType },
      {
        onSuccess: () => {
          toast.success(`Plan ${selectedPlan?.displayName ?? selectedType} asignado a ${name}`);
          handleOpenChange(false);
        },
        // Sin onError: el backend explica el rechazo en español (p. ej. que Stripe o Mercado Pago
        // siguen cobrando) y el interceptor de axios ya lo muestra. El diálogo queda abierto.
      }
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0"
          aria-label={`Cambiar plan de ${name}`}
          title="Cambiar plan"
        >
          <Crown className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Cambiar plan de {name}</DialogTitle>
          <DialogDescription>Se asigna a mano, sin ningún cobro, y rige para todos los restaurantes del dueño.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm">
            Plan actual: <span className="font-medium">{subscription?.plan.displayName ?? currentType}</span>
            {subscription && subscription.status !== "ACTIVE" && (
              <span className="text-muted-foreground"> · {statusLabel(subscription.status)}</span>
            )}
          </p>

          {billed && subscription?.paymentProvider && (
            <InlineNotice tone="warning" role="alert">
              Este usuario tiene una suscripción que cobra {providerLabel(subscription.paymentProvider)}. Tiene que
              cancelarla él mismo antes de poder asignarle un plan a mano.
            </InlineNotice>
          )}

          <div className="space-y-2">
            <label htmlFor={`plan-${user.id}`} className="text-sm font-medium">
              Nuevo plan
            </label>
            <select
              id={`plan-${user.id}`}
              className={cn(
                "h-10 w-full rounded-md border px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:[color-scheme:dark]",
                FORM_INPUT_CLASS
              )}
              value={selectedType}
              disabled={billed || assign.isPending}
              onChange={(event) => setChoice(event.target.value)}
            >
              {!selectedPlan && <option value={selectedType}>{selectedType}</option>}
              {plans.map((plan) => (
                <option key={plan.id} value={plan.planType}>
                  {plan.displayName} ({plan.planType})
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">{billingEffect(selectedType, subscription)}</p>
            {selectedPlan && (
              <p className="text-xs text-muted-foreground">
                Platos: {formatLimit(selectedPlan.maxMenuItems)} · Mesas: {formatLimit(selectedPlan.maxTables)} ·
                Empleados: {formatLimit(selectedPlan.maxEmployees)} · Categorías:{" "}
                {formatLimit(selectedPlan.maxCategories)} · Delivery: {selectedPlan.deliveryEnabled ? "sí" : "no"}
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={billed || unchanged || assign.isPending}>
            {assign.isPending ? "Asignando..." : "Asignar plan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
