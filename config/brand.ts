/**
 * Brand logo: the single place it is defined (same mark as the admin panel).
 *
 * It is drawn by BrandLogo/BrandMark and generates the tab and mobile icons
 * (/favicon.svg, /favicon.ico and /apple-touch-icon.png, see lib/brandIcons.tsx).
 *
 * - `mark`: the symbol. `svg` is the content of the <svg> tag (without the tag) and `viewBox`
 *   that tag's viewBox. It should be square.
 * - `wordmark`: the name written next to the symbol; `accent` is drawn in the brand color.
 */

const PRIMARY = '#F97316';
const ON_PRIMARY = '#FFFFFF';

export interface BrandData {
  wordmark: {
    lead: string;
    accent: string;
  };
  colors: {
    primary: string;
  };
  mark: {
    viewBox: string;
    svg: string;
  };
}

export const BRAND: BrandData = {
  wordmark: { lead: 'Order', accent: 'Now' },
  colors: { primary: PRIMARY },
  // A speech bubble (the order) with a serving cloche (the dish) inside.
  mark: {
    viewBox: '0 0 64 64',
    svg: `<path d="M16 0h32a16 16 0 0 1 16 16v24a16 16 0 0 1-16 16H25l-11 8v-8.4A16 16 0 0 1 0 40V16A16 16 0 0 1 16 0z" fill="${PRIMARY}"/>
<path d="M14.5 36a17.5 17.5 0 0 1 35 0z" fill="${ON_PRIMARY}"/>
<circle cx="32" cy="15.6" r="3.6" fill="${ON_PRIMARY}"/>
<rect x="9.5" y="38.6" width="45" height="5.4" rx="2.7" fill="${ON_PRIMARY}"/>
<path d="M21 31.5a11.5 11.5 0 0 1 6.5-8" stroke="${PRIMARY}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  },
};
