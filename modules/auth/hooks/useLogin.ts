"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";
import { loginAdminService, logoutService } from "@auth/services/authService";
import { useAuthStore } from "@auth/store/auth";
import { hasSuperAdminRole } from "@auth/utils/roles";
import { clearSession } from "@auth/utils/session";
import { IUser } from "../types/user";
import { AxiosError } from "axios";

export const NOT_SUPER_ADMIN_MESSAGE =
  "Esta cuenta no tiene acceso al panel de superadministración";

export const useLogin = () => {
  const router = useRouter();
  const { login: loginStore } = useAuthStore();

  const loginMutation = useMutation({
    mutationFn: loginAdminService,
    onSuccess: (response) => {
      // /auth/admin/login also admits ROLE_ADMIN and ROLE_MULTI_ADMIN (they belong to the restaurant
      // panel). This panel is for the platform operator only: do not persist the session.
      if (!hasSuperAdminRole(response.roles)) {
        clearSession();
        // The tokens were already issued: revoke them (best-effort, never blocks the message).
        void logoutService({
          accessToken: response.token,
          refreshToken: response.refreshToken,
        }).catch(() => undefined);
        toast.error(NOT_SUPER_ADMIN_MESSAGE);
        return;
      }

      const user: IUser = {
        id: response.user.id,
        email: response.user.email,
        firstName: response.user.firstName,
        lastName: response.user.lastName,
        imageURL: response.user.imageURL,
        emailVerified: false,
        establishments: response.establishments || [],
        roles: response.roles,
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString()
      };

      const { token, refreshToken, tokenExpiresIn } = response;
      loginStore(token, refreshToken, tokenExpiresIn, user);

      router.push("/dashboard");
    },
    onError: (error: AxiosError<any>) => {
      const status = error.response?.status;
      const code = error.response?.data?.code;

      // The request opts out of the interceptor's toasts (skipErrorToast): every case shows ONE message here.
      if (code === "EMAIL_NOT_VERIFIED") {
        toast.info("Verificación de email requerida", {
          description: "Tu cuenta necesita verificación de email para activarse.",
        });
      } else if (status === 401) {
        toast.error("Credenciales incorrectas", {
          description: "Revisa tu correo y tu contraseña e intenta nuevamente.",
        });
      } else if (status === 403) {
        toast.error("Acceso denegado", { description: NOT_SUPER_ADMIN_MESSAGE });
      } else if (status === 429) {
        toast.error("Demasiados intentos", {
          description: "Espera unos minutos antes de volver a intentar iniciar sesión.",
        });
      } else if (!error.response) {
        toast.error("No se pudo conectar con el servidor", {
          description: "Revisa tu conexión e intenta nuevamente.",
        });
      } else {
        toast.error("Error de autenticación", {
          description: error.response.data?.message ?? "Ocurrió un error inesperado. Intenta nuevamente.",
        });
      }
    },
  });

  const handleLogin = (email: string, password: string) => {
    loginMutation.mutate({ email, password });
  };

  return { handleLogin, isLoading: loginMutation.isPending };
};
