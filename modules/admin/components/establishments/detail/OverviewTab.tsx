import { Activity, Building2, Check, Crown, Layers, Package, Store, X } from "lucide-react";
import { BrandChip } from "@/components/common/BrandChip";
import { BreakableEmail } from "@/components/common/BreakableEmail";
import { InitialsAvatar } from "@/components/common/InitialsAvatar";
import { InlineNotice } from "@/components/common/InlineNotice";
import { StatusPill, type StatusPillTone } from "@/components/common/StatusPill";
import { getUserDisplayName, getUserInitials } from "@/components/layouts/sidebarProfile";
import { timeAgo } from "@/modules/notifications/utils/timeAgo";
import type {
  PlatformDetailActivity,
  PlatformDetailCounts,
  PlatformDetailEstablishment,
  PlatformDetailOwner,
  PlatformDetailPlan,
} from "../../../types/establishment";
import {
  AMENITIES,
  PLAN_USAGE_KEYS,
  PLAN_USAGE_LABELS,
  checkoutModeLabel,
  floorPlanLabel,
  formatDate,
  formatDateTime,
  formatInteger,
  formatMoney,
  phoneHref,
  planTypeLabel,
  safeHttpUrl,
  subscriptionStatusTone,
} from "../../../utils/establishmentDetail";
import { memberPlanToSubscription } from "../../../utils/establishmentMembers";
import { ownerRoleLabel } from "../../../utils/ownerRoles";
import { staffRoleLabel } from "../../../utils/staffRoles";
import { isAssignedPlanInForce, isAssignedPlanLapsed, providerLabel, statusLabel } from "../../../utils/subscriptionLabels";
import { RemoveAssignedPlanDialog } from "../../users/RemoveAssignedPlanDialog";
import { DetailCard, KeyValueList, Unavailable, type KeyValueItem } from "./DetailCard";
import { SafeImage } from "./SafeImage";
import { UsageBar } from "./UsageBar";

const LINK_CLASS =
  "rounded-sm text-brand-dark underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:text-brand-lighter";

const yesNo = (value: boolean) => (value ? "Sí" : "No");

// ---- Datos y contacto ----

/** The website as a link only when it is an http(s) URL; anything else the owner typed is plain text. */
function Website({ value }: { value: string }) {
  const href = safeHttpUrl(value);
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
      {value}
    </a>
  ) : (
    <>{value}</>
  );
}

function ContactCard({ establishment }: { establishment: PlatformDetailEstablishment }) {
  const tel = phoneHref(establishment.phone);

  const items: KeyValueItem[] = [
    { label: "Nombre", value: establishment.name },
    { label: "País", value: establishment.country },
    { label: "Provincia o estado", value: establishment.state },
    { label: "Ciudad", value: establishment.city },
    { label: "Dirección", value: establishment.address },
    {
      label: "Teléfono",
      value: tel ? (
        <a href={tel} className={LINK_CLASS}>
          {establishment.phone}
        </a>
      ) : (
        establishment.phone
      ),
    },
    {
      label: "Email",
      value: establishment.email ? (
        <a href={`mailto:${establishment.email}`} className={LINK_CLASS}>
          <BreakableEmail email={establishment.email} />
        </a>
      ) : null,
    },
    { label: "Sitio web", value: establishment.website ? <Website value={establishment.website} /> : null },
    { label: "Creado el", value: formatDate(establishment.createdAt) },
    { label: "ID", value: <span className="tabular-nums">{establishment.id}</span> },
  ];

  return (
    <DetailCard title="Datos y contacto" icon={Building2}>
      <KeyValueList items={items} />
    </DetailCard>
  );
}

// ---- Perfil del local ----

/** A yes/no pill: the text says "Sí" or "No", the icon and color only reinforce it. */
function FlagPill({ label, on }: { label: string; on: boolean }) {
  return (
    <li>
      <StatusPill tone={on ? "success" : "neutral"} icon={on ? Check : X}>
        {label}: {yesNo(on)}
      </StatusPill>
    </li>
  );
}

function ProfileCard({ establishment }: { establishment: PlatformDetailEstablishment }) {
  const hasImages = Boolean(safeHttpUrl(establishment.profileImageUrl) || safeHttpUrl(establishment.menuBannerUrl));
  const zones = establishment.floorPlans;

  const items: KeyValueItem[] = [
    { label: "Descripción", value: establishment.description, multiline: true },
    { label: "Tipo de cocina", value: establishment.cuisineType },
    { label: "Capacidad", value: establishment.capacity != null ? `${formatInteger(establishment.capacity)} personas` : null },
    { label: "Horarios", value: establishment.openingHours, multiline: true },
    { label: "Radio de entrega", value: establishment.deliveryRadius != null ? `${formatInteger(establishment.deliveryRadius)} km` : null },
    { label: "Modo de cobro", value: checkoutModeLabel(establishment.checkoutMode) },
    // The theme is free text the owner's app stores as it is: shown only when there is one.
    ...(establishment.theme ? [{ label: "Tema", value: establishment.theme }] : []),
  ];

  return (
    <DetailCard title="Perfil del local" icon={Store}>
      {hasImages && (
        <div className="space-y-3">
          <SafeImage src={establishment.menuBannerUrl} alt={`Banner del menú de ${establishment.name}`} className="h-28 w-full rounded-lg sm:h-32" />
          <SafeImage src={establishment.profileImageUrl} alt={`Imagen de perfil de ${establishment.name}`} className="h-16 w-16 rounded-lg" />
        </div>
      )}

      <KeyValueList items={items} />

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Servicios</h3>
        <ul className="flex flex-wrap gap-2" aria-label="Servicios del local">
          {AMENITIES.map(({ key, label }) => (
            <FlagPill key={key} label={label} on={establishment[key]} />
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Zonas del salón <span className="font-normal text-zinc-500 dark:text-zinc-400">({zones.length})</span>
        </h3>
        {zones.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Todavía no cargó planos del salón.</p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label="Zonas del salón">
            {zones.map((zone, index) => (
              <li key={`${zone.floor ?? "sin-piso"}-${index}`}>
                <BrandChip icon={Layers}>{floorPlanLabel(zone)}</BrandChip>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DetailCard>
  );
}

// ---- Dueño y plan ----

function OwnerBlock({ owner }: { owner: PlatformDetailOwner }) {
  const tel = phoneHref(owner.phoneNumber);

  return (
    <div className="flex items-start gap-3">
      <InitialsAvatar initials={getUserInitials(owner)} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="font-medium text-zinc-900 [overflow-wrap:anywhere] dark:text-white">{getUserDisplayName(owner)}</p>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          <a href={`mailto:${owner.email}`} className={LINK_CLASS}>
            <BreakableEmail email={owner.email} />
          </a>
        </p>
        {owner.phoneNumber && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {tel ? (
              <a href={tel} className={LINK_CLASS}>
                {owner.phoneNumber}
              </a>
            ) : (
              owner.phoneNumber
            )}
          </p>
        )}
        {owner.roles.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 pt-0.5" aria-label="Roles del dueño">
            {owner.roles.map((role) => (
              <li key={role.name}>
                <BrandChip title={`Nivel ${role.level}`}>{staffRoleLabel(ownerRoleLabel(role.name))}</BrandChip>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function PlanBlock({ owner, plan }: { owner: PlatformDetailOwner; plan: PlatformDetailPlan }) {
  const planTone: StatusPillTone = plan.status !== "ACTIVE" ? "warning" : plan.planType === "FREE" ? "neutral" : "info";
  const billing = plan.paymentProvider ? providerLabel(plan.paymentProvider) : plan.planType !== "FREE" ? "Sin cobro" : null;
  const subscription = memberPlanToSubscription(plan);
  // A plan given to the owner by hand, from before plans became per establishment: while the end the backend sends
  // (`assignedPlanCoveredUntil`) is ahead it covers all their establishments. Once it passed, the row still reads ACTIVE
  // (or CANCELED) but covers nothing, and the card must not claim otherwise.
  const assigned = isAssignedPlanInForce(subscription);
  // The owner holds no plan that says anything about this establishment: FREE in good standing billed by nobody (the usual
  // case now that plans are per establishment) or an assigned plan that already lapsed. Their rows are left out.
  const ownerHoldsNoPlan =
    isAssignedPlanLapsed(subscription) || (plan.planType === "FREE" && plan.status === "ACTIVE" && !plan.paymentProvider);
  // `planType` is the owner's; `effectivePlanType`, `limits`, `usage` and `deliveryEnabled` are THIS establishment's (its
  // own payments and free periods count, FREE when it is locked). They differ either way: another establishment of the
  // same owner can read another tier. Comparing them is about the owner's plan, so it only counts while that row is drawn:
  // an establishment with a tier of its own under an owner without a plan is the normal case, not a warning.
  const differs = !ownerHoldsNoPlan && plan.effectivePlanType !== plan.planType;
  const ownTier = ownerHoldsNoPlan && plan.effectivePlanType !== "FREE";
  const ownerName = getUserDisplayName(owner);

  const items: KeyValueItem[] = [
    {
      label: "Plan de este establecimiento",
      value: <StatusPill tone={plan.effectivePlanType === "FREE" ? "neutral" : "info"}>{planTypeLabel(plan.effectivePlanType)}</StatusPill>,
    },
    ...(ownerHoldsNoPlan
      ? []
      : [
          { label: assigned ? "Plan asignado al dueño" : "Plan del dueño", value: <StatusPill tone={planTone}>{plan.displayName}</StatusPill> },
          { label: "Estado", value: <StatusPill tone={subscriptionStatusTone(plan.status)}>{statusLabel(plan.status)}</StatusPill> },
          { label: "Cobra", value: billing },
        ]),
    { label: "Delivery en este establecimiento", value: yesNo(plan.deliveryEnabled) },
  ];

  return (
    <div className="space-y-4">
      <KeyValueList items={items} />

      {assigned && (
        <InlineNotice tone="info" role="note">
          <p>
            Es un plan que se le asignó al dueño antes de que los planes fueran por establecimiento: cubre a todos sus establecimientos
            hasta el {formatDate(plan.assignedPlanCoveredUntil)}. Ya no se asignan planes al dueño: para darle uno a un solo
            establecimiento, usa Bonificaciones o la pestaña Suscripción.
          </p>
          <div className="mt-2">
            <RemoveAssignedPlanDialog userId={owner.id} name={ownerName} subscription={subscription} variant="button" />
          </div>
        </InlineNotice>
      )}

      {differs && plan.effectivePlanType === "FREE" && (
        <InlineNotice tone="warning" role="note">
          Nada cubre a este establecimiento: está bloqueado o, si el servidor tiene activado el plan Free, funciona con ese plan. En los dos
          casos rigen los límites del plan Free. Revisa su pestaña Suscripción antes de registrar un pago para desbloquearlo.
        </InlineNotice>
      )}
      {differs && plan.effectivePlanType !== "FREE" && (
        <InlineNotice tone="info" role="note">
          Este establecimiento tiene el plan {planTypeLabel(plan.effectivePlanType)}, distinto del plan del dueño: rigen los límites de ese plan.
        </InlineNotice>
      )}
      {ownTier && (
        <InlineNotice tone="info" role="note">
          Este establecimiento tiene el plan {planTypeLabel(plan.effectivePlanType)} por un pago o una bonificación propios, no por el dueño:
          rigen los límites de ese plan.
        </InlineNotice>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Uso frente a los límites</h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">Uso de este establecimiento: los límites se aplican a cada uno por separado.</p>
        <ul className="space-y-3" aria-label="Uso del plan">
          {PLAN_USAGE_KEYS.map((key) => (
            <UsageBar key={key} label={PLAN_USAGE_LABELS[key]} used={plan.usage[key]} limit={plan.limits[key]} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function OwnerPlanCard({ owner, plan }: { owner: PlatformDetailOwner; plan: PlatformDetailPlan | null }) {
  return (
    <DetailCard title="Dueño y plan" icon={Crown}>
      <OwnerBlock owner={owner} />
      <div className="border-t border-zinc-200/70 pt-4 dark:border-white/10">
        {plan ? <PlanBlock owner={owner} plan={plan} /> : <Unavailable />}
      </div>
    </DetailCard>
  );
}

// ---- Actividad ----

function ActivityCard({ activity, counts }: { activity: PlatformDetailActivity | null; counts: PlatformDetailCounts | null }) {
  const content: KeyValueItem[] | null = counts
    ? [
        { label: "Grupos de opciones", value: formatInteger(counts.optionGroups) },
        { label: "Promociones", value: formatInteger(counts.promotions) },
        { label: "Clientes con pedidos", value: formatInteger(counts.diners) },
      ]
    : null;

  return (
    <DetailCard title="Actividad" icon={Activity}>
      {activity ? (
        <div className="space-y-4">
          <KeyValueList
            items={[
              {
                label: "Último pedido",
                value: activity.lastOrderAt ? (
                  <>
                    {timeAgo(activity.lastOrderAt)}
                    <span className="block text-xs text-zinc-500 dark:text-zinc-400">{formatDateTime(activity.lastOrderAt)}</span>
                  </>
                ) : (
                  "Todavía no tuvo pedidos"
                ),
              },
              { label: "Pedidos, últimas 24 h", value: formatInteger(activity.orders24h) },
              { label: "Pedidos, últimos 30 días", value: formatInteger(activity.orders30d) },
              { label: "Ventas, últimas 24 h", value: formatMoney(activity.sales24h, activity.currency) },
              { label: "Ventas, últimos 30 días", value: formatMoney(activity.sales30d, activity.currency) },
            ]}
          />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Son ventanas móviles: las últimas 24 horas y los últimos 30 días contados desde ahora, no el día ni el mes calendario.
            {activity.currency === null && " La moneda no está disponible: los importes van sin símbolo."}
          </p>
        </div>
      ) : (
        <Unavailable />
      )}

      <div className="space-y-2 border-t border-zinc-200/70 pt-4 dark:border-white/10">
        <h3 className="flex items-center gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          <Package className="h-4 w-4" aria-hidden="true" />
          Contenido del local
        </h3>
        {content ? <KeyValueList items={content} /> : <Unavailable />}
      </div>
    </DetailCard>
  );
}

interface OverviewTabProps {
  establishment: PlatformDetailEstablishment;
  owner: PlatformDetailOwner;
  counts: PlatformDetailCounts | null;
  plan: PlatformDetailPlan | null;
  activity: PlatformDetailActivity | null;
}

/** "Resumen": the data and profile of the venue on one side, the owner, their plan and the activity on the other. */
export function OverviewTab({ establishment, owner, counts, plan, activity }: OverviewTabProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div className="min-w-0 space-y-4">
        <ContactCard establishment={establishment} />
        <ProfileCard establishment={establishment} />
      </div>
      <div className="min-w-0 space-y-4">
        <OwnerPlanCard owner={owner} plan={plan} />
        <ActivityCard activity={activity} counts={counts} />
      </div>
    </div>
  );
}
