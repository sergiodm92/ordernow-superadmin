import { appleTouchIconResponse } from '@/lib/brandIcons';

export const dynamic = 'force-static';

export function GET() {
  return appleTouchIconResponse();
}
