import { Banknote, ShoppingBag } from "lucide-react";
import { StatCard } from "@/components/common/StatCard";
import type { PlatformDetailActivity, PlatformDetailCounts } from "../../../types/establishment";
import { COUNT_KEYS } from "../../../utils/establishmentGroups";
import { formatInteger, formatMoney } from "../../../utils/establishmentDetail";
import { COUNT_COLUMNS } from "../countColumns";

interface DetailStatsProps {
  /** null when the counts could not be read: the figures show "—", never a made-up 0. */
  counts: PlatformDetailCounts | null;
  /** null when the activity could not be read: its two cards are left out (the Actividad card says why). */
  activity: PlatformDetailActivity | null;
}

/** The figures on top of the page: what the establishment holds, and (when it loaded) its orders and sales of the last 24 hours. */
export function DetailStats({ counts, activity }: DetailStatsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {COUNT_KEYS.map((key, index) => {
          const { icon, label, definition } = COUNT_COLUMNS[key];
          return (
            <StatCard
              key={key}
              // On a phone (two columns) the odd last card takes the whole row instead of leaving a hole.
              className={index === COUNT_KEYS.length - 1 ? "col-span-2 sm:col-span-1" : undefined}
              icon={icon}
              label={label}
              hint={definition}
              value={counts ? formatInteger(counts[key]) : "—"}
              subtitle={counts ? undefined : "No disponible"}
            />
          );
        })}
      </div>
      {activity && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatCard
            icon={ShoppingBag}
            tone="secondary"
            label="Pedidos (24 h)"
            hint="Pedidos de las últimas 24 horas, contados hacia atrás desde ahora."
            value={formatInteger(activity.orders24h)}
          />
          <StatCard
            icon={Banknote}
            tone="secondary"
            label="Ventas (24 h)"
            hint="Ventas de las últimas 24 horas, contadas hacia atrás desde ahora."
            value={formatMoney(activity.sales24h, activity.currency)}
          />
        </div>
      )}
    </div>
  );
}
