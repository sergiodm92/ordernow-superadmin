import api from "@/config/api.axios";
import { ApiBody, ApiRawBody, Schemas } from "@/types/api";
import { Role } from "@/modules/admin/types/role";
import { IEstablishment } from "../types/user";

type LoginData = ApiBody<"/api/v1/auth/admin/login", "post">;

type RawAuthResponse = Schemas["AuthResponseDto"];

interface AuthResponse {
  token: string;
  refreshToken: string;
  tokenExpiresIn: number;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    imageURL?: string;
  };
  roles: Role[];
  establishments: IEstablishment[];
}

// Decodifica el payload de un JWT y calcula segundos hasta la expiración
const getTokenExpiresIn = (jwt: string): number => {
  try {
    const [, payloadB64] = jwt.split(".");
    const payload = JSON.parse(
      typeof window === "undefined"
        ? Buffer.from(payloadB64, "base64").toString("utf-8")
        : atob(payloadB64.replace(/-/g, "+").replace(/_/g, "/"))
    );
    if (typeof payload.exp === "number") {
      return payload.exp - Math.floor(Date.now() / 1000);
    }
  } catch {
    // ignore
  }
  return 3600;
};

type ChangePasswordData = ApiBody<"/api/v1/auth/change-password", "post">;

export const loginAdminService = async ({email, password}: LoginData): Promise<AuthResponse> => {
  // useLogin shows its own (Spanish, per status) messages: the interceptor must not toast these failures too.
  const response = await api.post<{ data: RawAuthResponse }>(
    "/auth/admin/login",
    { email, password },
    { skipErrorToast: true }
  );
  const raw = response.data.data;
  const backendUser = raw.user;

  return {
    token: raw.accessToken,
    refreshToken: raw.refreshToken,
    tokenExpiresIn: getTokenExpiresIn(raw.accessToken),
    user: {
      id: backendUser.id,
      email: backendUser.email,
      firstName: backendUser.firstName,
      lastName: backendUser.lastName,
      imageURL: backendUser.imageUrl ?? undefined,
    },
    roles: backendUser.roles,
    // Establishment.id is a Postgres bigint, serialized as a string.
    establishments: raw.establishments.map((e) => ({
      ...e,
      id: Number(e.id),
    })),
  };
};

interface LogoutOptions {
  /** Blacklisted along with the access token, so it cannot be exchanged for new tokens. */
  refreshToken?: string | null;
  /** Only for a session that is not in the auth store (it is read from there otherwise). */
  accessToken?: string;
}

// Best-effort: callers must never block a local logout on this call, so it has a short timeout
// and the interceptor does not toast its failures.
const LOGOUT_TIMEOUT_MS = 5000;

// POST /auth/logout?refreshToken=... blacklists the Bearer access token and, when given, the refresh token.
export const logoutService = async ({ refreshToken, accessToken }: LogoutOptions = {}) => {
  const response = await api.post<ApiRawBody<"/api/v1/auth/logout", "post">>("/auth/logout", null, {
    params: refreshToken ? { refreshToken } : undefined,
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    timeout: LOGOUT_TIMEOUT_MS,
    skipErrorToast: true,
  });
  return response.data;
};

// POST /auth/change-password validates currentPassword + a PASSWORD_CHANGE 2FA code
// in a single call — request the code first via requestPasswordChangeCodeService.
export const changePasswordService = async (data: ChangePasswordData) => {
  // The form maps the 401s (wrong current password / wrong code) to Spanish messages itself.
  const response = await api.post<ApiRawBody<"/api/v1/auth/change-password", "post">>(
    "/auth/change-password",
    data,
    { skipErrorToast: true }
  );
  return response.data;
};

export const requestPasswordChangeCodeService = async () => {
  // /auth/2fa/generate is x-raw-response (not wrapped in the {success,message,data} envelope).
  const response = await api.post<ApiRawBody<"/api/v1/auth/2fa/generate", "post">>(
    "/auth/2fa/generate",
    { verificationType: "PASSWORD_CHANGE" },
    { skipErrorToast: true }
  );
  return response.data;
};
