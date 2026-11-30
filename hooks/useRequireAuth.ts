import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuthStore } from '@/modules/auth/store/auth';
import { hasSuperAdminRole } from '@/modules/auth/utils/roles';
import { clearSession } from '@/modules/auth/utils/session';
import { useHydrated } from '@/hooks/useHydrated';

/**
 * Gate for the dashboard: only a hydrated session of a SUPER_ADMIN passes. Anyone else is sent to
 * /login after wiping what is left of the session.
 *
 * Wiping matters: a stale `auth-storage` cookie (localStorage cleared but the cookie still there)
 * makes the middleware bounce /login -> /dashboard, which would loop with this redirect forever.
 */
export const useRequireAuth = () => {
  const router = useRouter();
  const hydrated = useHydrated();
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);

  const hasSession = !!user && !!token;
  const isSuperAdmin = hasSuperAdminRole(user?.roles);
  const isAuthorized = hydrated && hasSession && isSuperAdmin;

  useEffect(() => {
    if (!hydrated || isAuthorized) return;

    if (hasSession && !isSuperAdmin) {
      toast.error('Acceso denegado', {
        description: 'No tienes permisos para acceder a esta sección',
      });
    }

    clearSession();
    router.replace('/login');
  }, [hydrated, isAuthorized, hasSession, isSuperAdmin, router]);

  return {
    isAuthorized,
    isLoading: !isAuthorized,
  };
};
