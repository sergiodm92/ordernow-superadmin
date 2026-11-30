import * as React from 'react';
import { BRAND } from '@/config/brand';
import { cn } from '@/lib/utils';

/** The symbol from config/brand.ts. Decorative: the name is given by `BrandWordmark` or the adjacent text. */
const BrandMark = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox={BRAND.mark.viewBox}
    aria-hidden="true"
    focusable="false"
    className={cn('h-8 w-8 shrink-0', className)}
    dangerouslySetInnerHTML={{ __html: BRAND.mark.svg }}
  />
);

/** The written name: `lead` takes the surrounding text color and `accent` the brand color. */
const BrandWordmark = ({ className }: { className?: string }) => (
  <span className={cn('font-bold tracking-tight whitespace-nowrap', className)}>
    {BRAND.wordmark.lead}
    <span style={{ color: BRAND.colors.primary }}>{BRAND.wordmark.accent}</span>
  </span>
);

const SIZES = {
  sm: { gap: 'gap-2', mark: 'h-6 w-6', text: 'text-lg' },
  md: { gap: 'gap-2.5', mark: 'h-8 w-8', text: 'text-xl' },
  lg: { gap: 'gap-3', mark: 'h-10 w-10', text: 'text-2xl' },
} as const;

interface BrandLogoProps {
  size?: keyof typeof SIZES;
  className?: string;
  /** Small label under the wordmark (e.g. "Superadmin"). */
  caption?: string;
}

/** Symbol + name. The color of `lead` comes from `className` (text-foreground, text-white...). */
const BrandLogo = ({ size = 'md', className, caption }: BrandLogoProps) => (
  <span
    role="img"
    aria-label={`${BRAND.wordmark.lead}${BRAND.wordmark.accent}${caption ? ` ${caption}` : ''}`}
    className={cn('inline-flex items-center', SIZES[size].gap, className)}
  >
    <BrandMark className={SIZES[size].mark} />
    {caption ? (
      <span className="flex flex-col leading-none">
        <BrandWordmark className={SIZES[size].text} />
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          {caption}
        </span>
      </span>
    ) : (
      <BrandWordmark className={SIZES[size].text} />
    )}
  </span>
);

export { BrandLogo, BrandMark, BrandWordmark };
export type { BrandLogoProps };
