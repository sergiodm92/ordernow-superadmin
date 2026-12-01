import { Bell, Check, CreditCard, Settings, X } from "lucide-react";
import { StatusPill } from "@/components/common/StatusPill";
import { InlineNotice } from "@/components/common/InlineNotice";
import type {
  PlatformDetailEstablishment,
  PlatformDetailGateway,
  PlatformDetailPayments,
  PlatformDetailSettings,
} from "../../../types/establishment";
import {
  NOTIFICATION_PREFERENCES,
  formatDate,
  formatDateTime,
  formatMoney,
  gatewayModeLabel,
  gatewayStatus,
  ingredientModeLabel,
  languageLabel,
} from "../../../utils/establishmentDetail";
import { DetailCard, KeyValueList, Unavailable, type KeyValueItem } from "./DetailCard";

const yesNo = (value: boolean) => (value ? "Sí" : "No");

/** Until when delivery is paused, in the venue's own time zone; "No está pausado" when there is no date or it already passed. */
const deliveryPause = (settings: PlatformDetailSettings): string => {
  const until = settings.deliveryPausedUntil;
  if (!until || new Date(until).getTime() <= Date.now()) return "No está pausado";
  return formatDateTime(until, settings.timezone);
};

function SettingsCard({ settings }: { settings: PlatformDetailSettings | null }) {
  const items: KeyValueItem[] = settings
    ? [
        { label: "Zona horaria", value: settings.timezone },
        { label: "Moneda", value: settings.currency },
        { label: "Idioma", value: languageLabel(settings.language) },
        { label: "Modo de ingredientes", value: ingredientModeLabel(settings.ingredientMode) },
        { label: "Caja abierta requerida", value: yesNo(settings.requireOpenRegister) },
        { label: "Servicio por separado", value: yesNo(settings.allowSeparateServing) },
        { label: "Delivery habilitado", value: yesNo(settings.deliveryOrdersEnabled) },
        { label: "Costo de envío", value: formatMoney(settings.deliveryFee, settings.currency) },
        { label: "Delivery pausado hasta", value: deliveryPause(settings) },
        { label: "Marca", value: settings.brandName },
        {
          label: "Datos de transferencia",
          value: (
            <StatusPill tone={settings.hasTransferData ? "success" : "neutral"} icon={settings.hasTransferData ? Check : X}>
              {settings.hasTransferData ? "Configurados" : "Sin configurar"}
            </StatusPill>
          ),
        },
      ]
    : [];

  return (
    <DetailCard title="Configuración" icon={Settings}>
      {settings ? (
        <>
          <KeyValueList items={items} />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Por seguridad el panel no muestra los datos bancarios: solo si el local los configuró.
          </p>
        </>
      ) : (
        <Unavailable />
      )}
    </DetailCard>
  );
}

function NotificationsCard({ establishment }: { establishment: PlatformDetailEstablishment }) {
  return (
    <DetailCard title="Avisos del local" icon={Bell}>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">Qué avisos eligió recibir el personal de este local.</p>
      <ul className="flex flex-wrap gap-2" aria-label="Preferencias de avisos">
        {NOTIFICATION_PREFERENCES.map(({ key, label }) => {
          const on = establishment[key];
          return (
            <li key={key}>
              <StatusPill tone={on ? "success" : "neutral"} icon={on ? Check : X}>
                {label}: {on ? "Activado" : "Desactivado"}
              </StatusPill>
            </li>
          );
        })}
      </ul>
    </DetailCard>
  );
}

function GatewayPanel({ name, gateway }: { name: string; gateway: PlatformDetailGateway }) {
  const status = gatewayStatus(gateway);

  return (
    <div className="space-y-3 rounded-lg border border-zinc-200/70 p-4 dark:border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium text-zinc-900 dark:text-white">{name}</h3>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
      </div>
      <KeyValueList
        items={[
          { label: "Modo", value: gatewayModeLabel(gateway) },
          { label: "Conectado el", value: gateway.connectedAt ? formatDate(gateway.connectedAt) : null },
        ]}
      />
      {gateway.needsReconnect && (
        <InlineNotice tone="warning" role="note">
          La conexión dejó de funcionar: el dueño tiene que volver a conectarla.
        </InlineNotice>
      )}
    </div>
  );
}

function PaymentsCard({ payments }: { payments: PlatformDetailPayments | null }) {
  return (
    <DetailCard title="Pagos online" icon={CreditCard}>
      {payments ? (
        <div className="space-y-4">
          <GatewayPanel name="Mercado Pago" gateway={payments.mercadoPago} />
          <GatewayPanel name="MODO" gateway={payments.modo} />
        </div>
      ) : (
        <Unavailable />
      )}
    </DetailCard>
  );
}

interface SettingsPaymentsTabProps {
  establishment: PlatformDetailEstablishment;
  settings: PlatformDetailSettings | null;
  payments: PlatformDetailPayments | null;
}

/** "Configuración y pagos": the operating settings, the alerts the venue receives and its online payment connections. */
export function SettingsPaymentsTab({ establishment, settings, payments }: SettingsPaymentsTabProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <SettingsCard settings={settings} />
      <div className="min-w-0 space-y-4">
        <NotificationsCard establishment={establishment} />
        <PaymentsCard payments={payments} />
      </div>
    </div>
  );
}
