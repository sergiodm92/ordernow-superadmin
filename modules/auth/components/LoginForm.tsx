"use client";

import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { Button, Label, Input } from "@ui/index";
import { useLogin } from "@auth/hooks/useLogin";
import { loginSchema } from "@auth/validations/authValidation";
import { PasswordInput } from "./PasswordInput";
import { LoginFormValues } from "../types/login";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Lock, Mail, Shield } from "lucide-react";

export const LoginForm = () => {
  const { handleLogin, isLoading } = useLogin();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: yupResolver(loginSchema),
  });

  const onSubmit = (data: LoginFormValues) => {
    handleLogin(data.email, data.password);
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-brand-subtle via-brand-secondary-subtle to-brand-muted dark:from-zinc-900 dark:via-zinc-800 dark:to-zinc-900">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-16 h-72 w-72 rounded-full bg-brand/10 blur-3xl dark:bg-brand/10" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-brand-secondary/10 blur-3xl dark:bg-brand-secondary/5" />

      <main className="relative flex min-h-screen items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm sm:max-w-md">
          <div className="rounded-2xl border border-zinc-200/60 bg-white/80 p-6 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/70 sm:p-8">
            <div className="mb-8">
              <div className="mb-6">
                <BrandLogo size="lg" caption="Superadmin" className="text-zinc-900 dark:text-white" />
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
                Iniciar sesión
              </h1>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Ingresa con tu cuenta de superadministrador para gestionar la plataforma.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
              <div>
                <Label htmlFor="email" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Correo electrónico
                </Label>
                <div className="relative mt-2">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <Mail className="h-5 w-5 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
                  </div>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="username"
                    placeholder="superadmin@ordernow.com"
                    aria-invalid={errors.email ? true : undefined}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    {...register("email")}
                    className={`block w-full rounded-lg border-zinc-300 bg-white pl-10 shadow-sm placeholder:text-zinc-400 focus-visible:border-brand focus-visible:ring-brand/40 dark:border-zinc-700 dark:bg-zinc-800/60 dark:placeholder:text-zinc-500 ${
                      errors.email ? "border-red-500 dark:border-red-500/70" : ""
                    }`}
                  />
                </div>
                {errors.email && (
                  <p id="email-error" role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="password" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Contraseña
                </Label>
                <div className="mt-2">
                  <PasswordInput
                    error={errors.password?.message}
                    register={register}
                    autoComplete="current-password"
                    leftIcon={<Lock className="h-5 w-5" aria-hidden="true" />}
                  />
                </div>
              </div>

              <Button
                type="submit"
                variant="brand"
                disabled={isLoading}
                aria-busy={isLoading}
                className="h-11 w-full rounded-lg font-medium"
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Verificando acceso...
                  </span>
                ) : (
                  "Iniciar sesión"
                )}
              </Button>
            </form>

            <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-zinc-500 dark:text-zinc-400">
              <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Acceso restringido a los superadministradores de la plataforma
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
