import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface BrandChipProps {
  children: ReactNode;
  icon?: LucideIcon;
  className?: string;
  title?: string;
}

/** A small brand-tinted tag (a permission name, a feature, a count): not a status, so it is not a StatusPill. */
export const BrandChip = ({ children, icon: Icon, className, title }: BrandChipProps) => (
  <span
    title={title}
    className={cn(
      'inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-medium text-brand-dark dark:bg-brand/15 dark:text-brand-lighter',
      className
    )}
  >
    {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
    {children}
  </span>
);
