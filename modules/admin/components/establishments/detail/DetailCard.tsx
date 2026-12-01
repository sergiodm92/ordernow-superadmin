import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertCircle } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { GlassCard } from "@/components/common/GlassCard";
import { cn } from "@/lib/utils";

interface DetailCardProps {
  title: string;
  icon: LucideIcon;
  /** Next to the title, on the right (a link, a count). */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** One block of the detail page: a glass card with an icon, a title (an h2, so the page has an outline) and its content. */
export function DetailCard({ title, icon: Icon, actions, children, className }: DetailCardProps) {
  const headingId = useId();

  return (
    <GlassCard role="group" aria-labelledby={headingId} className={cn("min-w-0", className)}>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={headingId} className="flex min-w-0 items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-dark dark:bg-brand/20 dark:text-brand-lighter">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            {title}
          </h2>
          {actions}
        </div>
        {children}
      </CardContent>
    </GlassCard>
  );
}

/** What a block shows when the backend could not read it: said in words, never a made-up 0. */
export function Unavailable({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-center gap-1.5 text-sm text-zinc-500 dark:text-zinc-400", className)}>
      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      No disponible
    </p>
  );
}

export interface KeyValueItem {
  label: string;
  /** null, undefined or "" shows an em dash. */
  value: ReactNode;
  /** Keeps the line breaks of a text the owner typed (opening hours, a description). */
  multiline?: boolean;
}

const isEmpty = (value: ReactNode) => value === null || value === undefined || value === "";

/** A definition list (a real `dl`): the label above the value on a phone, next to it from `sm`. Long values wrap, they never widen the card. */
export function KeyValueList({ items, className }: { items: readonly KeyValueItem[]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-zinc-200/70 text-sm dark:divide-white/10", className)}>
      {items.map(({ label, value, multiline }) => (
        <div key={label} className="grid gap-x-4 gap-y-0.5 py-2 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)]">
          <dt className="text-zinc-500 dark:text-zinc-400">{label}</dt>
          <dd className={cn("min-w-0 text-zinc-900 [overflow-wrap:anywhere] dark:text-white", multiline && "whitespace-pre-line")}>
            {isEmpty(value) ? <span className="text-zinc-500 dark:text-zinc-400">—</span> : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
