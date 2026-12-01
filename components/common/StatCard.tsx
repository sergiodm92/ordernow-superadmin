'use client';

import { useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { ErrorState } from './ErrorState';
import { GlassCard } from './GlassCard';

/** Color of the icon chip. */
export type StatCardTone = 'brand' | 'success' | 'secondary' | 'accent' | 'warning' | 'danger';

/** Color of the line under the value: `up`/`down` are green/red, the rest is neutral. */
export type StatCardSubtitleTone = 'up' | 'down' | 'neutral';

const TONE_CLASSES: Record<StatCardTone, { chip: string; icon: string }> = {
  brand: { chip: 'bg-brand/10', icon: 'text-brand' },
  success: { chip: 'bg-brand-success/10', icon: 'text-brand-success dark:text-brand-success-light' },
  secondary: { chip: 'bg-brand-secondary/10', icon: 'text-brand-secondary-hover dark:text-brand-secondary-light' },
  accent: { chip: 'bg-brand-accent/10', icon: 'text-brand-accent' },
  warning: { chip: 'bg-amber-500/10', icon: 'text-amber-600 dark:text-amber-400' },
  danger: { chip: 'bg-red-500/10', icon: 'text-red-600 dark:text-red-400' },
};

const SUBTITLE_CLASSES: Record<StatCardSubtitleTone, string> = {
  up: 'text-green-700 dark:text-green-400',
  down: 'text-red-700 dark:text-red-400',
  neutral: 'text-zinc-500 dark:text-zinc-400',
};

interface StatCardProps {
  icon: LucideIcon;
  tone?: StatCardTone;
  label: string;
  value: string | number;
  subtitle?: string;
  subtitleTone?: StatCardSubtitleTone;
  /** What the figure counts: a tooltip on the label (hover and keyboard focus), also read by screen readers. */
  hint?: string;
  /** Shows a skeleton in place of the value and the subtitle. */
  isLoading?: boolean;
  /** The figure could not be read: shows "—" (never a made-up 0) and, with `onRetry`, a "Reintentar" button. */
  isError?: boolean;
  onRetry?: () => void;
  className?: string;
}

const LABEL_CLASS = 'text-sm font-medium text-zinc-500 dark:text-zinc-400';

/** The label of a card that explains its figure: a focusable trigger for the tooltip, the definition always in the page for screen readers. */
const HintedLabel = ({ label, hint }: { label: string; hint: string }) => {
  const descriptionId = useId();

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-describedby={descriptionId}
            className={cn(
              LABEL_CLASS,
              'cursor-help rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background'
            )}
          >
            {label}
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-[260px] text-center">{hint}</TooltipContent>
      </Tooltip>
      <span id={descriptionId} className="sr-only">
        {hint}
      </span>
    </TooltipProvider>
  );
};

/** A figure card: title and icon chip on top, big value, optional line under it. Grid: `grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`. */
export const StatCard = ({
  icon: Icon,
  tone = 'brand',
  label,
  value,
  subtitle,
  subtitleTone = 'neutral',
  hint,
  isLoading = false,
  isError = false,
  onRetry,
  className,
}: StatCardProps) => (
  <GlassCard className={cn('transition-shadow duration-200 hover:shadow-md', className)}>
    <CardContent className="p-6">
      <div className="mb-4 flex items-center justify-between">
        {hint ? <HintedLabel label={label} hint={hint} /> : <span className={LABEL_CLASS}>{label}</span>}
        <div className={cn('rounded-xl p-2', TONE_CLASSES[tone].chip)}>
          <Icon className={cn('h-5 w-5', TONE_CLASSES[tone].icon)} aria-hidden="true" />
        </div>
      </div>
      {isLoading ? (
        <div aria-hidden="true" data-testid="stat-card-skeleton">
          <Skeleton className="mb-2 h-8 w-20" />
          <Skeleton className="h-3 w-32" />
        </div>
      ) : isError ? (
        <>
          <div aria-hidden="true" className="mb-1 text-2xl font-bold text-zinc-500 dark:text-zinc-400">
            —
          </div>
          <ErrorState size="card" message="No se pudo cargar." onRetry={onRetry} />
        </>
      ) : (
        <>
          <div className="text-2xl font-bold text-zinc-900 dark:text-white">{value}</div>
          {subtitle && <p className={cn('mt-1 text-xs', SUBTITLE_CLASSES[subtitleTone])}>{subtitle}</p>}
        </>
      )}
    </CardContent>
  </GlassCard>
);
