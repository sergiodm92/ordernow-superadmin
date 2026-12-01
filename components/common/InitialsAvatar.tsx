import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface InitialsAvatarProps {
  /** One or two letters. Ignored when `children` is given. */
  initials?: string;
  /** Something else to draw in the circle (an icon). */
  children?: ReactNode;
  className?: string;
}

/**
 * A round 32px avatar with the brand gradient (the sidebar's user block, the owner rows of a table).
 * Decorative: the name always sits next to it, so it is hidden from assistive tech.
 */
export const InitialsAvatar = ({ initials, children, className }: InitialsAvatarProps) => (
  <div
    aria-hidden="true"
    className={cn(
      'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-secondary text-xs font-bold text-white',
      className
    )}
  >
    {children ?? initials}
  </div>
);
