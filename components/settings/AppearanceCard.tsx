"use client";

import { useTheme } from "next-themes";
import { Monitor, Moon, Palette, Sun, type LucideIcon } from "lucide-react";
import { GlassCard } from "@/components/common/GlassCard";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const THEMES: { value: string; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Monitor },
];

/** Light, dark or the system's theme. It is kept in this browser (next-themes), not in the account. */
export function AppearanceCard() {
  const { theme, setTheme } = useTheme();

  return (
    <GlassCard>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-zinc-900 dark:text-white">
          <Palette className="h-5 w-5 text-brand" aria-hidden="true" />
          Apariencia
        </CardTitle>
        <CardDescription className="text-zinc-500 dark:text-zinc-400">
          Elige cómo se ve el panel. Se guarda en este navegador.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div role="group" aria-label="Tema" className="grid grid-cols-3 gap-3">
          {THEMES.map(({ value, label, icon: Icon }) => {
            const selected = theme === value;
            return (
              <Button
                key={value}
                type="button"
                variant="ghost"
                aria-pressed={selected}
                onClick={() => setTheme(value)}
                className={cn(
                  "h-auto flex-col gap-1.5 rounded-lg border p-3 text-sm",
                  selected
                    ? "border-brand bg-brand/10 hover:bg-brand/10"
                    : "border-zinc-200 hover:bg-zinc-100 dark:border-white/10 dark:hover:bg-white/5"
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
              </Button>
            );
          })}
        </div>
      </CardContent>
    </GlassCard>
  );
}
