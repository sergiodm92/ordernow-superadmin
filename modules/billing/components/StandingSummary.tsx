"use client";

import { StatusPill } from "@/components/common/StatusPill";
import { cn } from "@/lib/utils";
import { standingHelp, standingLabel, standingTone, SUBSCRIBER_STANDINGS, type SubscriberStanding } from "../utils/subscribers";

interface StandingSummaryProps {
  counts: Record<SubscriberStanding, number>;
  /** The filter on: its card is pressed. "" is every restaurant. */
  selected: "" | SubscriberStanding;
  onSelect: (standing: "" | SubscriberStanding) => void;
  disabled?: boolean;
}

const CARD_CLASS =
  "flex min-w-[8.5rem] flex-1 flex-col items-start gap-1 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:opacity-60";
const IDLE_CLASS = "border-zinc-300 bg-white/80 hover:bg-zinc-100 dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:hover:bg-zinc-700/60";
const PRESSED_CLASS = "border-brand bg-brand/10";

/**
 * How many restaurants stand in each place, as buttons that filter the table: tap "Pago vencido" to see who is late,
 * tap it again to see everybody. It counts the whole platform: the filters of the table do not change what it says.
 */
export const StandingSummary = ({ counts, selected, onSelect, disabled }: StandingSummaryProps) => {
  // A state this panel does not know only gets a card when there is one, so it never hides in a silent total
  const standings: SubscriberStanding[] = counts.UNKNOWN > 0 ? [...SUBSCRIBER_STANDINGS, "UNKNOWN"] : [...SUBSCRIBER_STANDINGS];
  return (
    <div role="group" aria-label="Filtrar por estado del pago" className="flex flex-wrap gap-2">
      {standings.map((standing) => {
        const pressed = selected === standing;
        return (
          <button
            key={standing}
            type="button"
            aria-pressed={pressed}
            disabled={disabled}
            title={standingHelp(standing)}
            onClick={() => onSelect(pressed ? "" : standing)}
            className={cn(CARD_CLASS, pressed ? PRESSED_CLASS : IDLE_CLASS)}
          >
            <StatusPill tone={standingTone(standing)}>{standingLabel(standing)}</StatusPill>
            <span className="text-2xl font-semibold text-zinc-900 dark:text-white">{counts[standing]}</span>
          </button>
        );
      })}
    </div>
  );
};
