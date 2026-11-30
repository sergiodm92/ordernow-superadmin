"use client";

import { LogOut } from "lucide-react";
import { useSidebar } from "@/contexts/SidebarContext";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface SidebarLogoutButtonProps {
  onClick: () => void;
  /** Logout in flight: the button is disabled and shows a spinner. */
  isPending?: boolean;
}

const LABEL = "Cerrar sesión";
const PENDING_LABEL = "Cerrando sesión...";

const SPINNER = (
  <span
    aria-hidden="true"
    className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-400 border-t-transparent"
  />
);

const BUTTON_CLASS =
  "text-zinc-500 dark:text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400 transition-[color,background-color,transform] duration-200 ease-out-custom active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background";

/** "Cerrar sesión" at the foot of the sidebar; folded, it is an icon with a tooltip. */
export function SidebarLogoutButton({ onClick, isPending = false }: SidebarLogoutButtonProps) {
  const { isCollapsed } = useSidebar();

  if (isCollapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={isPending ? PENDING_LABEL : LABEL}
            onClick={onClick}
            disabled={isPending}
            className={`flex items-center justify-center w-10 h-10 mx-auto rounded-xl ${BUTTON_CLASS}`}
          >
            {isPending ? SPINNER : <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />}
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="right"
          sideOffset={12}
          className="rounded-lg border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium shadow-lg"
        >
          {LABEL}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isPending}
      className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium ${BUTTON_CLASS}`}
    >
      {isPending ? SPINNER : <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />}
      <span>{isPending ? PENDING_LABEL : LABEL}</span>
    </button>
  );
}
