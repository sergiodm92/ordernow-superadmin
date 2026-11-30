"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { NotificationBell } from "@/modules/notifications/components/NotificationBell";

interface MobileHeaderProps {
  onOpenMenu: () => void;
  isMenuOpen: boolean;
}

/** Top bar below `md`, where there is no sidebar: the menu button, the brand and the notification bell. */
export function MobileHeader({ onOpenMenu, isMenuOpen }: MobileHeaderProps) {
  return (
    <header
      className="sticky top-0 z-30 flex h-14 items-center gap-3 px-4 md:hidden
        bg-white/80 dark:bg-zinc-950/90 backdrop-blur-xl
        border-b border-zinc-200/60 dark:border-white/[0.06]"
    >
      <button
        type="button"
        aria-label="Abrir menú de navegación"
        aria-expanded={isMenuOpen}
        aria-haspopup="dialog"
        onClick={onOpenMenu}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl
          border border-zinc-200 dark:border-white/10
          bg-zinc-50 dark:bg-white/5
          text-zinc-700 dark:text-zinc-300
          hover:bg-zinc-100 dark:hover:bg-white/10
          transition-[color,background-color,transform] duration-200 ease-out-custom active:scale-[0.97]
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background"
      >
        <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>

      <Link
        href="/dashboard"
        aria-label="OrderNow Superadmin, ir al inicio"
        className="min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background"
      >
        <BrandLogo size="sm" caption="Superadmin" className="text-zinc-900 dark:text-white" />
      </Link>

      <div className="ml-auto">
        <NotificationBell
          side="bottom"
          align="end"
          className="text-muted-foreground hover:bg-brand/10 hover:text-brand dark:hover:bg-brand/10 dark:hover:text-brand-light"
        />
      </div>
    </header>
  );
}
