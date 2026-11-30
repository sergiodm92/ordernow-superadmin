"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GlassCard } from "@/components/common/GlassCard";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "./PasswordInput";
import {
  changePasswordWith2FASchema,
  verifyChangePasswordCodeSchema
} from "../validations/authValidation";
import {
  ChangePasswordWith2FAFormValues,
  VerifyChangePasswordCodeFormValues,
  ChangePasswordStep
} from "../types/changePasswordWith2FA";
import {
  requestPasswordChangeCodeService,
  changePasswordService
} from "../services/authService";
import { toast } from "sonner";
import { Lock, Mail, Shield, CheckCircle, ArrowLeft } from "lucide-react";

/**
 * Both services opt out of the interceptor's toasts (their 401s are business errors), so every
 * failure is explained here, in Spanish. The backend's own text is English and aimed at developers.
 */
export const getChangePasswordErrorMessage = (error: unknown, fallback: string): string => {
  if (!isAxiosError(error)) return fallback;

  const status = error.response?.status;
  const backendMessage: string = error.response?.data?.message ?? "";

  if (!error.response) return "No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.";
  if (status === 429) return "Demasiados intentos. Espera un tiempo antes de volver a intentarlo.";
  if (status === 401 && /current password/i.test(backendMessage)) return "La contraseña actual es incorrecta.";
  if (status === 401 && /code/i.test(backendMessage)) {
    return "El código de verificación es inválido o venció. Si agotaste los intentos, vuelve atrás y solicita uno nuevo.";
  }
  if (status === 401) return "Tu sesión no es válida. Cierra sesión e ingresa nuevamente.";
  return fallback;
};

const INPUT_CLASS =
  "rounded-lg border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 focus-visible:border-brand focus-visible:ring-brand/40";

export const ChangePasswordWith2FAForm = () => {
  const [currentStep, setCurrentStep] = useState<ChangePasswordStep>("password");
  const [isLoading, setIsLoading] = useState(false);
  const [passwordData, setPasswordData] = useState<ChangePasswordWith2FAFormValues | null>(null);

  const passwordForm = useForm<ChangePasswordWith2FAFormValues>({
    resolver: yupResolver(changePasswordWith2FASchema),
    mode: "onChange",
  });

  const verifyForm = useForm<VerifyChangePasswordCodeFormValues>({
    resolver: yupResolver(verifyChangePasswordCodeSchema),
    mode: "onChange",
  });

  const handlePasswordSubmit = async (data: ChangePasswordWith2FAFormValues) => {
    setIsLoading(true);
    try {
      await requestPasswordChangeCodeService();

      setPasswordData(data);
      setCurrentStep("verify");
      toast.success("Código de verificación enviado a tu email");
    } catch (error) {
      toast.error(getChangePasswordErrorMessage(error, "No se pudo enviar el código de verificación. Intenta nuevamente."));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifySubmit = async (data: VerifyChangePasswordCodeFormValues) => {
    if (!passwordData) return;

    setIsLoading(true);
    try {
      await changePasswordService({
        currentPassword: passwordData.currentPassword,
        newPassword: passwordData.newPassword,
        confirmPassword: passwordData.confirmPassword,
        twoFactorCode: data.code,
      });

      setCurrentStep("success");
      toast.success("Contraseña cambiada exitosamente");
    } catch (error) {
      toast.error(getChangePasswordErrorMessage(error, "No se pudo cambiar la contraseña. Intenta nuevamente."));
    } finally {
      setIsLoading(false);
    }
  };

  const resetForm = () => {
    setCurrentStep("password");
    setPasswordData(null);
    passwordForm.reset();
    verifyForm.reset();
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case "password":
        return (
          <form onSubmit={passwordForm.handleSubmit(handlePasswordSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">Contraseña actual</Label>
              <PasswordInput
                name="currentPassword"
                register={passwordForm.register}
                error={passwordForm.formState.errors.currentPassword?.message}
                placeholder="Tu contraseña actual"
                autoComplete="current-password"
                className="w-full"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="newPassword">Nueva contraseña</Label>
              <PasswordInput
                name="newPassword"
                register={passwordForm.register}
                error={passwordForm.formState.errors.newPassword?.message}
                placeholder="Tu nueva contraseña"
                autoComplete="new-password"
                className="w-full"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar nueva contraseña</Label>
              <PasswordInput
                name="confirmPassword"
                register={passwordForm.register}
                error={passwordForm.formState.errors.confirmPassword?.message}
                placeholder="Repite la nueva contraseña"
                autoComplete="new-password"
                className="w-full"
              />
            </div>
            <Button type="submit" variant="brand" disabled={isLoading} className="w-full rounded-xl">
              {isLoading ? "Enviando código..." : "Enviar código de verificación"}
            </Button>
          </form>
        );
      case "verify":
        return (
          <form onSubmit={verifyForm.handleSubmit(handleVerifySubmit)} className="space-y-6">
            <div className="text-center space-y-2">
              <div className="mx-auto w-12 h-12 bg-brand/10 rounded-full flex items-center justify-center">
                <Mail className="h-6 w-6 text-brand" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">Verificación por email</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Hemos enviado un código de 6 dígitos a tu correo electrónico.
                Ingrésalo a continuación para confirmar el cambio de contraseña.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="code" className="text-center block">Código de verificación</Label>
              <Input
                id="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                maxLength={6}
                aria-invalid={verifyForm.formState.errors.code ? true : undefined}
                className={`text-center text-2xl font-mono tracking-widest h-14 border-2 ${INPUT_CLASS}`}
                {...verifyForm.register("code")}
              />
              {verifyForm.formState.errors.code && (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400 text-center">{verifyForm.formState.errors.code.message}</p>
              )}
            </div>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={() => setCurrentStep("password")} className="flex-1 rounded-xl">
                <ArrowLeft className="h-4 w-4 mr-2" aria-hidden="true" />
                Volver
              </Button>
              <Button type="submit" variant="brand" disabled={isLoading} className="flex-1 rounded-xl">
                {isLoading ? "Verificando..." : "Verificar código"}
              </Button>
            </div>
          </form>
        );
      case "success":
        return (
          <div className="text-center space-y-6">
            <div className="mx-auto w-16 h-16 bg-brand-success/15 rounded-full flex items-center justify-center">
              <CheckCircle className="h-8 w-8 text-brand-success" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-semibold text-zinc-900 dark:text-white">¡Contraseña cambiada exitosamente!</h3>
              <p className="text-zinc-600 dark:text-zinc-400">Tu contraseña ha sido actualizada correctamente.</p>
            </div>
            <Button onClick={resetForm} variant="brand" className="rounded-xl">
              Cambiar contraseña nuevamente
            </Button>
          </div>
        );
      default:
        return null;
    }
  };

  const getStepIcon = () => {
    switch (currentStep) {
      case "password": return <Lock className="h-5 w-5 text-brand" aria-hidden="true" />;
      case "verify": return <Shield className="h-5 w-5 text-brand" aria-hidden="true" />;
      case "success": return <CheckCircle className="h-5 w-5 text-brand-success" aria-hidden="true" />;
      default: return <Lock className="h-5 w-5 text-brand" aria-hidden="true" />;
    }
  };

  const getStepTitle = () => {
    switch (currentStep) {
      case "password": return "Cambiar contraseña";
      case "verify": return "Verificación en dos pasos";
      case "success": return "¡Completado!";
      default: return "Cambiar contraseña";
    }
  };

  const getStepDescription = () => {
    switch (currentStep) {
      case "password": return "Ingresa tu contraseña actual y la nueva contraseña. Te enviaremos un código de verificación por email.";
      case "verify": return "Verifica tu identidad con el código enviado a tu email.";
      case "success": return "Tu contraseña ha sido actualizada con éxito.";
      default: return "";
    }
  };

  return (
    <GlassCard>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-zinc-900 dark:text-white">
          {getStepIcon()}
          {getStepTitle()}
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">{getStepDescription()}</CardDescription>
      </CardHeader>
      <CardContent>{renderStepContent()}</CardContent>
    </GlassCard>
  );
};
