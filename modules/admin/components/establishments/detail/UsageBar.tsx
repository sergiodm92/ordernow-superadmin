import { Infinity as InfinityIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { usageMeter, type UsageTone } from "../../../utils/establishmentDetail";

const FILL_CLASS: Record<UsageTone, string> = {
  ok: "bg-brand",
  warning: "bg-amber-500",
  danger: "bg-red-500",
};

const FIGURE_CLASS: Record<UsageTone, string> = {
  ok: "text-zinc-900 dark:text-white",
  warning: "text-amber-700 dark:text-amber-300",
  danger: "text-red-700 dark:text-red-300",
};

// The color only reinforces the state: the words carry it too.
const toneNote = (tone: UsageTone, over: boolean): string | null =>
  tone === "ok" ? null : tone === "warning" ? "Cerca del límite" : over ? "Límite superado" : "Límite alcanzado";

interface UsageBarProps {
  label: string;
  used: number;
  /** The plan's cap; `-1` is unlimited. */
  limit: number;
}

/**
 * One line of a plan's usage: the label, "12 / 100" and a bar that fills as the limit nears (amber from 80 %,
 * red from 100 %). An unlimited limit has no percentage, so it gets the words and no bar.
 */
export function UsageBar({ label, used, limit }: UsageBarProps) {
  const meter = usageMeter(used, limit);
  const note = toneNote(meter.tone, meter.over);

  return (
    <li className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
        <span className="text-zinc-600 dark:text-zinc-300">{label}</span>
        <span className={cn("flex items-center gap-1.5 font-medium tabular-nums", FIGURE_CLASS[meter.tone])}>
          {meter.unlimited && <InfinityIcon className="h-3.5 w-3.5" aria-hidden="true" />}
          {meter.text}
          {note && <span className="text-xs font-normal">· {note}</span>}
        </span>
      </div>
      {meter.unlimited ? null : (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={meter.limit ?? undefined}
          aria-valuenow={Math.min(meter.used, meter.limit ?? meter.used)}
          aria-valuetext={meter.valueText}
          className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-white/10"
        >
          <div className={cn("h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none", FILL_CLASS[meter.tone])} style={{ width: `${meter.percent}%` }} />
        </div>
      )}
    </li>
  );
}
