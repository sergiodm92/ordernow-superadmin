import { useAuthStore } from "@/modules/auth/store/auth";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import { useRolesStore } from "@/modules/admin/store/roles";
import { clearSessionCookie } from "./sessionCookie";

/**
 * localStorage keys of stores that no longer exist (the users and employees lists now live in the
 * react-query cache, in memory). Earlier versions persisted them with personal data, so a browser
 * that used one still holds them until a logout removes them here.
 */
const LEGACY_STORAGE_KEYS = ["users-storage", "employees-storage"];

/**
 * Wipes everything a session leaves in the browser: the auth store and its cookie, and the
 * persisted admin stores (they hold roles and, from older versions, users: personal data that
 * must not outlive the session or reach the next person who logs in on this browser).
 *
 * Every zustand store that uses `persist` must be reset here (state first, then its storage key,
 * because `persist` rewrites the key on every `setState`). The in-memory stores (establishments,
 * with owner ids and contact data) are reset too: they survive a client-side navigation. The react-query cache needs no wipe: it
 * lives in the dashboard layout, which unmounts (or the page reloads) on the way to /login.
 */
export const clearSession = (): void => {
  useAuthStore.getState().logout();

  useRolesStore.setState({ roles: [] });
  useRolesStore.persist.clearStorage();

  useEstablishmentsStore.setState({ establishments: [] });

  for (const key of LEGACY_STORAGE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.error(`[Session] Error clearing "${key}":`, error);
    }
  }

  clearSessionCookie();
};

/** Hard navigation to /login (drops every in-memory state). Does nothing if already there. */
export const redirectToLogin = (): void => {
  if (typeof window === "undefined" || window.location.pathname === "/login") return;
  window.location.assign("/login");
};
