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

/** El precio de un extra por mes; sin precio (o un backend que no trae el dato) = no se vende como extra. */
const extraPriceLabel = (price: number | null | undefined): string =>
  price === null || price === undefined ? "No se vende como extra" : `${formatArsPrice(price)} por mes`;

/** Lo que dice de este plan la página pública de precios, tal como lo guarda el backend. */
export function PlanPricingDetails({ plan }: { plan: Plan }) {
  const features = plan.pricingFeatures ?? [];
  // A code the catalog does not have (or a catalog that could not be read) shows as the code: never a blank chip.
  const { data: catalog, isLoading: isCatalogLoading } = usePricingFeatures();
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
          <h5 className={LABEL_CLASS}>App de repartidores como extra</h5>
          <p className={TEXT_CLASS}>{extraPriceLabel(plan.deliveryAddonPriceArs)}</p>
        </div>
        <div>
          <h5 className={LABEL_CLASS}>Facturación electrónica como extra</h5>
          <p className={TEXT_CLASS}>{extraPriceLabel(plan.invoicingAddonPriceArs)}</p>
        </div>
      </div>
    </div>
  );
}
