'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import GlobalLoading from '@/components/common/GlobalLoading';
import { useHydrated } from '@/hooks/useHydrated';
import { createQueryClient } from '@/providers/queryClient';

export function AppProvider({ children }: { children: React.ReactNode }) {
  // One client for the whole life of the app (a render must not build and drop one each time).
  const [queryClient] = useState(createQueryClient);

  // Nothing is drawn until hydration: the auth session lives in localStorage, which the server
  // does not know. No loading message and no extra effect chain: mounting is a single paint, and
  // useRequireAuth (inside the children) decides about the redirect right after.
  const isHydrated = useHydrated();

  if (!isHydrated) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <GlobalLoading />
    </QueryClientProvider>
  );
}
