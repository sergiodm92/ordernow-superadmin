import * as React from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** The glass surface of the dashboard cards, for elements that cannot be a <GlassCard> (a <li>, a Link...). */
export const GLASS_CARD =
  'bg-white/80 dark:bg-white/[0.03] border-zinc-200/60 dark:border-white/[0.06] backdrop-blur-sm shadow-sm rounded-xl';

/** A `Card` with the glass look. List cards use `CardContent className="p-6"` inside. */
export const GlassCard = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <Card ref={ref} className={cn(GLASS_CARD, className)} {...props} />
);
GlassCard.displayName = 'GlassCard';
