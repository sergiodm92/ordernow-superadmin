"use client";

import { useMemo, useState } from "react";
import { Crown, Eye, Pencil, SearchX, Star, Trash2, Truck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BrandChip } from "@/components/common/BrandChip";
import { DataTable, RowActionButton, type DataTableColumn } from "@/components/common/DataTable";
import { EmptyState } from "@/components/common/EmptyState";
import { FilterBar } from "@/components/common/FilterBar";
import { StatusPill } from "@/components/common/StatusPill";
import { Plan } from "../../types/plan";
import { formatArsPrice, formatUsdPrice } from "../../utils/formatPrice";
import {
  PLAN_MANUAL_ORDERS_ONLY_HINT,
  PLAN_MANUAL_ORDERS_ONLY_LABEL,
  PLAN_MODULES,
  PLAN_MODULE_INFO,
  PLAN_NO_MODULES_NOTE,
  PLAN_ONLINE_MENU_ONLY_LABEL,
  getPlanModuleLabels,
  normalizePlanModules,
} from "../../utils/planModules";
import { supportLabel } from "../../utils/planContent";
import { PlanPricingDetails } from "./PlanPricingDetails";

interface PlansTableProps {
  plans: Plan[];
  isLoading?: boolean;
  onEdit: (plan: Plan) => void;
  /** The user asked to delete the plan: the page confirms it. */
  onDelete: (planId: number) => void;
}

const formatLimit = (value: number) => (value === -1 ? "Ilimitado" : String(value));

/** Precio que cobra Mercado Pago (ARS) y, debajo, el USD de referencia. */
function PlanPrice({ ars, usd }: { ars: number | null | undefined; usd: number }) {
  const hasArsPrice = ars !== null && ars !== undefined;
  return (
    <div className="whitespace-nowrap">
      <div
        className={hasArsPrice ? "font-medium" : "text-zinc-500 dark:text-zinc-400"}
        title={hasArsPrice ? undefined : "Este plan no se puede comprar con Mercado Pago en este ciclo"}
      >
        {formatArsPrice(ars)}
      </div>
      <div className="text-xs text-zinc-500 dark:text-zinc-400">{formatUsdPrice(usd)} (ref.)</div>
    </div>
  );
}

/** Un plan sin dato de `active` no es "Inactivo": se muestra aparte. */
function PlanStatusPill({ active }: { active: boolean | undefined }) {
  if (active === true) return <StatusPill tone="success">Activo</StatusPill>;
  if (active === false) return <StatusPill tone="neutral">Inactivo</StatusPill>;
  return <StatusPill tone="warning">Sin dato</StatusPill>;
}

/**
 * El estado del plan y, aparte, cómo se ofrece: "Recomendado" lo marca la página de precios y "No se vende" lo
 * saca de la oferta sin desactivarlo (un plan que no se vende sigue activo para quien ya lo tiene).
 */
function PlanStatusPills({ plan }: { plan: Plan }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <PlanStatusPill active={plan.active} />
      {plan.recommended && (
        <StatusPill tone="info" icon={Star}>
          Recomendado
        </StatusPill>
      )}
      {plan.sellable === false && <StatusPill tone="warning">No se vende</StatusPill>}
    </div>
  );
}

/** El soporte del plan, corto: el nivel y, si lo hay, el canal por WhatsApp. */
function PlanSupport({ plan }: { plan: Plan }) {
  return (
    <div className="space-y-0.5 text-xs">
      <div className={plan.supportOnboarding ? undefined : "text-zinc-500 dark:text-zinc-400"}>
        {supportLabel(plan.supportOnboarding)}
      </div>
      {plan.supportWhatsapp && <div className="text-zinc-500 dark:text-zinc-400">+ WhatsApp</div>}
    </div>
  );
}

/** Los extras que la página de precios vende sobre el plan, con su precio por mes: la app de repartidores y la facturación electrónica. */
function PlanExtras({ plan }: { plan: Plan }) {
  const extras = [
    { label: "App de repartidores", price: plan.deliveryAddonPriceArs },
    { label: "Facturación", price: plan.invoicingAddonPriceArs },
  ].filter(({ price }) => price != null);
  if (extras.length === 0) return <div className="text-xs text-zinc-500 dark:text-zinc-400">Sin extras</div>;
  return (
    <div className="space-y-0.5 whitespace-nowrap text-xs text-zinc-500 dark:text-zinc-400">
      {extras.map(({ label, price }) => (
        <div key={label}>
          {label}: {formatArsPrice(price)}/mes
        </div>
      ))}
    </div>
  );
}

function DeliveryPill({
  enabled,
  enabledLabel,
  disabledLabel,
}: {
  enabled: boolean;
  enabledLabel: string;
  disabledLabel: string;
}) {
  return enabled ? (
    <StatusPill tone="success" icon={Truck}>
      {enabledLabel}
    </StatusPill>
  ) : (
    <StatusPill tone="neutral">{disabledLabel}</StatusPill>
  );
}

/**
 * How many of the modules a plan includes: "4 de 4 módulos", "Solo carta online" for a plan with none,
 * or "Sin dato" if the response does not carry the list (an older backend). The labels are in the tooltip.
 */
function PlanModulesPill({ modules }: { modules: readonly string[] | undefined }) {
  const included = normalizePlanModules(modules);
  if (included === undefined) return <StatusPill tone="warning">Sin dato</StatusPill>;
  if (included.length === 0) {
    return (
      <span title={PLAN_NO_MODULES_NOTE}>
        <StatusPill tone="neutral">{PLAN_ONLINE_MENU_ONLY_LABEL}</StatusPill>
      </span>
    );
  }
  return (
    <span title={getPlanModuleLabels(included).join(", ")}>
      <StatusPill tone={included.length === PLAN_MODULES.length ? "success" : "info"}>
        {included.length} de {PLAN_MODULES.length} módulos
      </StatusPill>
    </span>
  );
}

/**
 * The modules pill and, under it, the label of a plan whose restaurants only load orders by hand (`manualOrdersOnly`):
 * the tooltip says what that leaves out. A plan that does not say (an older backend) shows no label.
 */
function PlanModulesCell({ plan }: { plan: Plan }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <PlanModulesPill modules={plan.includedModules} />
      {plan.manualOrdersOnly === true && (
        <span title={PLAN_MANUAL_ORDERS_ONLY_HINT}>
          <StatusPill tone="info">{PLAN_MANUAL_ORDERS_ONLY_LABEL}</StatusPill>
        </span>
      )}
    </div>
  );
}

/** Every module with whether the plan includes it. A response without the list shows "Sin dato" instead. */
function PlanModulesDetail({ modules }: { modules: readonly string[] | undefined }) {
  const included = normalizePlanModules(modules);
  if (included === undefined) return <PlanModulesPill modules={modules} />;
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {PLAN_MODULES.map((module) => {
          const isIncluded = included.includes(module);
          return (
            <div key={module} className={DETAIL_LIMIT_CLASS}>
              <span className="text-sm">{PLAN_MODULE_INFO[module].label}</span>
              <StatusPill tone={isIncluded ? "success" : "neutral"}>
                {isIncluded ? "Incluido" : "No incluido"}
              </StatusPill>
            </div>
          );
        })}
      </div>
      {included.length === 0 && <p className="text-sm text-muted-foreground">{PLAN_NO_MODULES_NOTE}</p>}
    </div>
  );
}

const DETAIL_LABEL_CLASS = "mb-1 text-sm font-medium text-zinc-900 dark:text-white";
const DETAIL_LIMIT_CLASS =
  "flex items-center justify-between rounded-lg border border-zinc-200/60 p-2 dark:border-white/10";

export function PlansTable({ plans = [], isLoading = false, onEdit, onDelete }: PlansTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  // The plan being shown is kept while its dialog fades out, so the dialog does not blank mid-animation.
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const filteredPlans = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return (plans || []).filter(
      (plan) =>
        plan.displayName.toLowerCase().includes(term) ||
        plan.description.toLowerCase().includes(term) ||
        plan.planType.toLowerCase().includes(term)
    );
  }, [plans, searchTerm]);

  const columns: DataTableColumn<Plan>[] = [
    {
      key: "displayName",
      label: "Nombre",
      // The name goes straight into the cell (no inner element): the cell itself carries the weight.
      render: (plan) => plan.displayName,
      className: "font-medium text-zinc-900 dark:text-white",
    },
    { key: "planType", label: "Tipo", render: (plan) => <BrandChip>{plan.planType}</BrandChip> },
    {
      key: "monthlyPriceArs",
      label: "Precio mensual (ARS)",
      render: (plan) => <PlanPrice ars={plan.monthlyPriceArs} usd={plan.monthlyPriceUsd} />,
    },
    {
      key: "yearlyPriceArs",
      label: "Precio anual (ARS)",
      render: (plan) => <PlanPrice ars={plan.yearlyPriceArs} usd={plan.yearlyPriceUsd} />,
    },
    {
      key: "limits",
      label: "Límites",
      render: (plan) => (
        <div className="space-y-0.5 whitespace-nowrap text-xs">
          <div>Ítems: {formatLimit(plan.maxMenuItems)}</div>
          <div>Mesas: {formatLimit(plan.maxTables)}</div>
          <div>Cartas: {formatLimit(plan.maxMenus)}</div>
        </div>
      ),
    },
    {
      key: "includedModules",
      label: "Módulos",
      render: (plan) => <PlanModulesCell plan={plan} />,
    },
    {
      key: "deliveryEnabled",
      label: "Delivery",
      render: (plan) => <DeliveryPill enabled={plan.deliveryEnabled} enabledLabel="Sí" disabledLabel="No" />,
    },
    { key: "extras", label: "Extras", render: (plan) => <PlanExtras plan={plan} /> },
    { key: "support", label: "Soporte", render: (plan) => <PlanSupport plan={plan} /> },
    { key: "active", label: "Estado", render: (plan) => <PlanStatusPills plan={plan} /> },
  ];

  const emptyState =
    plans.length === 0 ? (
      <EmptyState icon={Crown} title="Sin planes" message="Todavía no hay planes creados." />
    ) : (
      <EmptyState icon={SearchX} title="Sin resultados" message="Ningún plan coincide con la búsqueda." />
    );

  return (
    <div className="space-y-4">
      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Buscar planes..."
        onClear={() => setSearchTerm("")}
      />

      <DataTable
        data={filteredPlans}
        columns={columns}
        rowKey={(plan) => plan.id}
        isLoading={isLoading}
        emptyState={emptyState}
        actions={(plan) => (
          <>
            <RowActionButton
              label={`Ver el detalle de ${plan.displayName}`}
              icon={Eye}
              onClick={() => {
                setSelectedPlan(plan);
                setDetailOpen(true);
              }}
            />
            <RowActionButton label={`Editar ${plan.displayName}`} icon={Pencil} tone="edit" onClick={() => onEdit(plan)} />
            <RowActionButton
              label={`Eliminar ${plan.displayName}`}
              icon={Trash2}
              tone="danger"
              onClick={() => onDelete(plan.id)}
            />
          </>
        )}
      />

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detalles del plan</DialogTitle>
            <DialogDescription>El plan tal como lo guarda el backend.</DialogDescription>
          </DialogHeader>
          {selectedPlan && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <h4 className={DETAIL_LABEL_CLASS}>Nombre</h4>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">{selectedPlan.displayName}</p>
                </div>
                <div>
                  <h4 className={DETAIL_LABEL_CLASS}>Tipo</h4>
                  <BrandChip>{selectedPlan.planType}</BrandChip>
                </div>
              </div>
              <div>
                <h4 className={DETAIL_LABEL_CLASS}>Descripción</h4>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{selectedPlan.description}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <h4 className={DETAIL_LABEL_CLASS}>Precio mensual (ARS)</h4>
                  <PlanPrice ars={selectedPlan.monthlyPriceArs} usd={selectedPlan.monthlyPriceUsd} />
                </div>
                <div>
                  <h4 className={DETAIL_LABEL_CLASS}>Precio anual (ARS)</h4>
                  <PlanPrice ars={selectedPlan.yearlyPriceArs} usd={selectedPlan.yearlyPriceUsd} />
                </div>
              </div>
              <div>
                <h4 className="mb-2 text-sm font-medium text-zinc-900 dark:text-white">Límites</h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ["Ítems del menú", selectedPlan.maxMenuItems],
                      ["Mesas", selectedPlan.maxTables],
                      ["Empleados", selectedPlan.maxEmployees],
                      ["Categorías", selectedPlan.maxCategories],
                      ["Cartas", selectedPlan.maxMenus],
                      ["Grupos de opciones", selectedPlan.maxOptionGroups],
                      ["Promociones", selectedPlan.maxPromotions],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className={DETAIL_LIMIT_CLASS}>
                      <span className="text-sm">{label}</span>
                      <BrandChip>{formatLimit(value)}</BrandChip>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="mb-2 text-sm font-medium text-zinc-900 dark:text-white">Módulos incluidos</h4>
                <PlanModulesDetail modules={selectedPlan.includedModules} />
              </div>
              {selectedPlan.manualOrdersOnly === true && (
                <div>
                  <h4 className={DETAIL_LABEL_CLASS}>{PLAN_MANUAL_ORDERS_ONLY_LABEL}</h4>
                  <p className="text-sm text-muted-foreground">{PLAN_MANUAL_ORDERS_ONLY_HINT}</p>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <h4 className={DETAIL_LABEL_CLASS}>Delivery</h4>
                  <DeliveryPill
                    enabled={selectedPlan.deliveryEnabled}
                    enabledLabel="Habilitado"
                    disabledLabel="Deshabilitado"
                  />
                </div>
                <div>
                  <h4 className={DETAIL_LABEL_CLASS}>Estado</h4>
                  <PlanStatusPill active={selectedPlan.active} />
                </div>
              </div>
              <PlanPricingDetails plan={selectedPlan} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
