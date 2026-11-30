// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { config, middleware } from "@/middleware";

/** The cookie the panel writes (js-cookie URL-encodes the JSON): only a token and the role names. */
const sessionCookie = (session: unknown) => `auth-storage=${encodeURIComponent(JSON.stringify(session))}`;

const SUPER_ADMIN = { token: "access-1", user: { roles: [{ name: "ROLE_SUPER_ADMIN" }] } };
const ADMIN_ONLY = { token: "access-1", user: { roles: [{ name: "ROLE_ADMIN" }] } };

const run = (path: string, cookie?: string) =>
  middleware(new NextRequest(`http://localhost:3000${path}`, { headers: cookie ? { cookie } : {} }));

const redirectedTo = (response: Response) => {
  const location = response.headers.get("location");
  return location ? new URL(location).pathname : null;
};
const passesThrough = (response: Response) => response.headers.get("x-middleware-next") === "1";

describe("middleware: rutas protegidas (/dashboard)", () => {
  it("sin cookie manda a /login", () => {
    expect(redirectedTo(run("/dashboard"))).toBe("/login");
    expect(redirectedTo(run("/dashboard/users"))).toBe("/login");
  });

  it("con una cookie ilegible manda a /login", () => {
    expect(redirectedTo(run("/dashboard", "auth-storage=%7Bnope"))).toBe("/login");
  });

  it("con una cookie sin token manda a /login", () => {
    expect(redirectedTo(run("/dashboard", sessionCookie({ user: SUPER_ADMIN.user })))).toBe("/login");
  });

  it("con una cookie sin ROLE_SUPER_ADMIN manda a /login (el panel es solo del superadmin)", () => {
    expect(redirectedTo(run("/dashboard", sessionCookie(ADMIN_ONLY)))).toBe("/login");
    expect(redirectedTo(run("/dashboard", sessionCookie({ token: "t", user: { roles: [] } })))).toBe("/login");
    expect(redirectedTo(run("/dashboard", sessionCookie({ token: "t" })))).toBe("/login");
  });

  it("con una cookie válida de superadmin deja pasar", () => {
    const response = run("/dashboard/plans", sessionCookie(SUPER_ADMIN));

    expect(passesThrough(response)).toBe(true);
    expect(redirectedTo(response)).toBeNull();
  });
});

describe("middleware: /login y la raíz", () => {
  it("/login con una sesión válida de superadmin manda a /dashboard", () => {
    expect(redirectedTo(run("/login", sessionCookie(SUPER_ADMIN)))).toBe("/dashboard");
  });

  it("/login sin cookie, con una cookie corrupta o de otro rol se puede abrir", () => {
    expect(passesThrough(run("/login"))).toBe(true);
    expect(passesThrough(run("/login", "auth-storage=%7Bnope"))).toBe(true);
    expect(passesThrough(run("/login", sessionCookie(ADMIN_ONLY)))).toBe(true);
  });

  it("la raíz manda a /dashboard (allí se decide si hay sesión)", () => {
    expect(redirectedTo(run("/"))).toBe("/dashboard");
  });

  it("el matcher cubre solo la raíz, /dashboard y /login", () => {
    expect(config.matcher).toEqual(["/", "/dashboard/:path*", "/login"]);
  });
});
