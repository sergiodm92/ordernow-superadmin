"use client";

import { useState, ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input, InputProps } from "@ui/index";
import { cn } from "@/lib/utils";

interface PasswordInputProps extends InputProps {
  error?: string;
  register: any;
  name?: string;
  className?: string;
  placeholder?: string;
  /** Icon drawn inside the field, on the left. */
  leftIcon?: ReactNode;
}

export const PasswordInput = ({
  error,
  register,
  name = "password",
  className,
  placeholder,
  leftIcon,
  autoComplete,
}: PasswordInputProps) => {
  const [showPassword, setShowPassword] = useState(false);
  const errorId = `${name}-error`;

  const defaultPlaceholder = name === "passwordRepeat" ? "Confirmar contraseña" : "Tu contraseña";

  return (
    <div>
      <div className="relative">
        {leftIcon && (
          <div className="absolute inset-y-0 left-0 z-10 flex items-center pl-3 pointer-events-none text-zinc-500 dark:text-zinc-400">
            {leftIcon}
          </div>
        )}
        <Input
          id={name}
          type={showPassword ? "text" : "password"}
          placeholder={placeholder ?? defaultPlaceholder}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          {...register(name)}
          className={cn(
            "pr-11 rounded-lg border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800/60 shadow-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus-visible:border-brand focus-visible:ring-brand/40",
            leftIcon && "pl-10",
            error && "border-red-500 dark:border-red-500/70",
            className
          )}
        />
        <button
          type="button"
          aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={showPassword}
          onClick={() => setShowPassword((visible) => !visible)}
          className="absolute inset-y-0 right-0 z-20 flex w-10 items-center justify-center rounded-r-lg text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors duration-150 ease-out-custom focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
};
