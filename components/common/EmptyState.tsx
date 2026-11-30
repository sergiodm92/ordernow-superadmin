import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon: LucideIcon;
  title?: string;
  message: string;
  /** A call to action under the message (e.g. a "Nuevo X" button). */
  action?: ReactNode;
  className?: string;
}

/** Nothing to show yet: icon chip, optional title, message and optional action. Static (no pulsing or bouncing). */
export const EmptyState = ({ icon: Icon, title, message, action, className }: EmptyStateProps) => (
  <div className={cn('flex flex-col items-center justify-center px-4 py-12 text-center', className)}>
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-brand-muted to-brand-secondary-subtle dark:from-brand-dark/20 dark:to-brand-secondary-hover/20">
      <Icon className="h-6 w-6 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
    </div>
    {title && <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{title}</p>}
    <p className={cn('text-sm text-zinc-500 dark:text-zinc-400', title && 'mt-1')}>{message}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
