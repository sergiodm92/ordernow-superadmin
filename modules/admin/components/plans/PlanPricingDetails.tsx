import { BrandChip } from "@/components/common/BrandChip";
import { StatusPill } from "@/components/common/StatusPill";
import { Skeleton } from "@/components/ui/skeleton";
import { usePricingFeatures } from "../../hooks/usePlatformSettings";
import type { Plan } from "../../types/plan";
import { formatArsPrice } from "../../utils/formatPrice";
import { supportLabel } from "../../utils/planContent";
import { pricingFeatureLabel } from "../../utils/pricingFeatures";

const LABEL_CLASS = "mb-1 text-sm font-medium text-zinc-900 dark:text-white";
const TEXT_CLASS = "text-sm text-zinc-500 dark:text-zinc-400";

/** Lo que dice de este plan la página pública de precios, tal como lo guarda el backend. */
export function PlanPricingDetails({ plan }: { plan: Plan }) {
  const features = plan.pricingFeatures ?? [];
  // A code the catalog does not have (or a catalog that could not be read) shows as the code: never a blank chip.
  const { data: catalog, isLoading: isCatalogLoading } = usePricingFeatures();
  const hasAddon = plan.deliveryAddonPriceArs !== null && plan.deliveryAddonPriceArs !== undefined;
  return (
    <div className="space-y-4">
      <h4 className="text-sm font-medium text-zinc-900 dark:text-white">Página de precios</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h5 className={LABEL_CLASS}>Recomendado</h5>
          <StatusPill tone={plan.recommended ? "info" : "neutral"}>{plan.recommended ? "Sí" : "No"}</StatusPill>
        </div>
        <div>
          <h5 className={LABEL_CLASS}>Se vende</h5>
          <StatusPill tone={plan.sellable === false ? "warning" : "success"}>
            {plan.sellable === false ? "No se vende" : "Sí"}
          </StatusPill>
        </div>
      </div>
      <div>
        <h5 className={LABEL_CLASS}>Qué incluye</h5>
        {features.length === 0 ? (
          <p className={TEXT_CLASS}>La página de precios no lista ninguna función.</p>
        ) : isCatalogLoading ? (
          <Skeleton role="status" aria-label="Cargando las funciones" className="h-6 w-48" />
        ) : (
          <div className="flex flex-wrap gap-2">
            {features.map((code) => (
              <BrandChip key={code}>{pricingFeatureLabel(catalog, code)}</BrandChip>
            ))}
          </div>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h5 className={LABEL_CLASS}>Soporte</h5>
          <p className={TEXT_CLASS}>
            {supportLabel(plan.supportOnboarding)}
            {plan.supportWhatsapp && " + canal directo por WhatsApp"}
          </p>
        </div>
        <div>
          <h5 className={LABEL_CLASS}>Delivery como extra</h5>
          <p className={TEXT_CLASS}>
            {hasAddon ? `${formatArsPrice(plan.deliveryAddonPriceArs)} por mes` : "No se vende como extra"}
          </p>
        </div>
      </div>
    </div>
  );
}
