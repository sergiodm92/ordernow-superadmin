import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  /** Buttons on the right ("Nuevo X" goes here, top-right of the header row). */
  actions?: ReactNode;
  className?: string;
}

/** The title block every dashboard page starts with: plain h1, optional subtitle, actions on the right. */
export const PageHeader = ({ title, subtitle, icon: Icon, actions, className }: PageHeaderProps) => (
  <div className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
    <div className="min-w-0">
      <h1 className="flex items-center gap-2 text-3xl font-bold text-zinc-900 [overflow-wrap:anywhere] dark:text-white">
        {Icon && <Icon className="h-7 w-7 shrink-0 text-brand" aria-hidden="true" />}
        {title}
      </h1>
      {subtitle && <p className="mt-1 text-sm text-zinc-500 [overflow-wrap:anywhere] dark:text-zinc-400">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
  </div>
);
