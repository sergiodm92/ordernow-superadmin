"use client";
import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { logoutService } from "@auth/services/authService";
import { useAuthStore } from "@auth/store/auth";
import { clearSession } from "@auth/utils/session";

/**
 * The one way to log out: revokes the session in the backend (best-effort), wipes every local
 * trace of it (tokens, cookie and the persisted users/employees/roles stores) and goes to /login.
 */
export const useLogout = () => {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const inFlight = useRef(false);

  const logout = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsLoggingOut(true);

    try {
      // The Bearer token comes from the store; the refresh token travels as a query param.
      await logoutService({ refreshToken: useAuthStore.getState().refreshToken });
    } catch {
      // Best-effort: an expired token, a network error or a 429 must not keep the admin logged in here.
    }

    clearSession();
    toast.success("Sesión cerrada");
    router.replace("/login");
    inFlight.current = false;
    setIsLoggingOut(false);
  }, [router]);

  return { logout, isLoggingOut };
};
