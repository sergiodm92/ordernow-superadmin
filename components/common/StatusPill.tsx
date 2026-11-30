import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type StatusPillTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

/** Light and dark pairs that pass AA contrast. */
const TONE_CLASSES: Record<StatusPillTone, string> = {
  success: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300',
  warning: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  danger: 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300',
  info: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  neutral: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-500/25 dark:text-zinc-300',
};

interface StatusPillProps {
  tone: StatusPillTone;
  children: ReactNode;
  icon?: LucideIcon;
  className?: string;
}

/** A small rounded status label ("Activo", "Verificado"...). The text carries the meaning; the color only reinforces it. */
export const StatusPill = ({ tone, children, icon: Icon, className }: StatusPillProps) => (
  <span
    data-tone={tone}
    className={cn(
      'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
      TONE_CLASSES[tone],
      className
    )}
  >
    {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
    {children}
  </span>
);
