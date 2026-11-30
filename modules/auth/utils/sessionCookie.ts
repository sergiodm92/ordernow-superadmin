import Cookies from "js-cookie";

export const AUTH_COOKIE_NAME = "auth-storage";

type RoleLike = { name?: string | null };

/**
 * Writes the cookie `middleware.ts` reads. It carries only what the middleware needs to decide
 * (an access token to prove a session exists and the role names): never the refresh token, the
 * user's profile or their permissions, which stay in localStorage through the auth store.
 *
 * `sameSite: lax` (not `strict`): a strict cookie is not sent when the panel is opened from a
 * link in another site (an email, Slack), which would bounce a logged-in admin to /login.
 * The API never reads this cookie (it uses the Bearer header), so there is no CSRF surface.
 */
export const writeSessionCookie = (token: string, roles: ReadonlyArray<RoleLike>): void => {
  Cookies.set(
    AUTH_COOKIE_NAME,
    JSON.stringify({ token, user: { roles: roles.map((role) => ({ name: role.name })) } }),
    {
      path: "/",
      sameSite: "lax",
      secure: typeof window !== "undefined" && window.location.protocol === "https:",
    }
  );
};

export const clearSessionCookie = (): void => {
  Cookies.remove(AUTH_COOKIE_NAME, { path: "/" });
};
