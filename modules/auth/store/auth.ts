import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { IUser } from "../types/user";
import { Role } from "@/modules/admin/types/role";
import { hasSuperAdminRole } from "../utils/roles";
import { clearSessionCookie, writeSessionCookie } from "../utils/sessionCookie";

const STORAGE_KEY = "auth-storage";

interface AuthState {
  user: IUser | null;
  token: string | null;
  refreshToken: string | null;
  tokenExpiresIn: number | null;
  login: (token: string, refreshToken: string, tokenExpiresIn: number, user: IUser) => void;
  /** Called by the axios interceptor after every refresh: this store is the single source of the tokens. */
  updateTokens: (token: string, refreshToken: string, tokenExpiresIn: number) => void;
  /** Local logout only. To revoke the tokens in the backend and wipe the persisted stores use `useLogout`. */
  logout: () => void;
  roles: Role[];
  // Getters computados
  isSuperAdmin: () => boolean;
  userRoles: () => Role[];
}

const EMPTY_SESSION = {
  user: null,
  token: null,
  refreshToken: null,
  tokenExpiresIn: null,
  roles: [] as Role[],
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      ...EMPTY_SESSION,

      login: (token, refreshToken, tokenExpiresIn, user) => {
        // Minimal cookie for the middleware (token + role names). The full user (with permissions)
        // stays in localStorage through Zustand persist.
        writeSessionCookie(token, user.roles || []);

        set({
          token,
          refreshToken,
          tokenExpiresIn,
          user,
          roles: user.roles || [],
        });
      },

      updateTokens: (token, refreshToken, tokenExpiresIn) => {
        writeSessionCookie(token, get().user?.roles || []);
        set({ token, refreshToken, tokenExpiresIn });
      },

      logout: () => {
        clearSessionCookie();
        // State first: `persist` rewrites the storage key on every `set`, so the key goes after.
        set(EMPTY_SESSION);
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (error) {
          console.error("[AuthStore] Error clearing the persisted session:", error);
        }
      },

      // Getters computados
      isSuperAdmin: () => hasSuperAdminRole(get().user?.roles),

      userRoles: () => get().user?.roles ?? [],
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => {
        return (state, error) => {
          if (error) {
            console.error("Auth store rehydration failed:", error);
          }
        };
      },
    }
  )
);

// Tabs share one session (localStorage + cookie) but each keeps its own in-memory copy of it. The
// refresh token is single use, so a tab that kept the old copy would send a rotated (refused) token
// and its failed refresh would end the session of every tab. The `storage` event fires in the OTHER
// tabs whenever one of them writes the key (a refresh, a login, a logout): re-read it.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key === STORAGE_KEY && event.storageArea === window.localStorage) {
      void useAuthStore.persist.rehydrate();
    }
  });
}
