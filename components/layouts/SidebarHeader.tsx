"use client";

import Link from "next/link";
import { PanelLeft, PanelLeftClose, X } from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { useSidebar } from "@/contexts/SidebarContext";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const TOOLTIP_CLASS =
  "rounded-lg border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium shadow-lg";

const TOGGLE_BUTTON_CLASS =
  "flex items-center justify-center rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/5 text-brand dark:text-brand-light hover:bg-brand-subtle dark:hover:bg-brand/10 hover:border-brand-lighter dark:hover:border-brand/30 hover:shadow-[0_0_8px_hsl(var(--brand)/0.15)] transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out-custom active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background";

/** Desktop only: folds or unfolds the sidebar. Folded, its name moves to a tooltip. */
function CollapseToggle() {
  const { isCollapsed, setIsCollapsed } = useSidebar();
  // The accessible name stays fixed and `aria-expanded` carries the state; the tooltip names the action.
  const action = isCollapsed ? "Expandir menú" : "Contraer menú";
  const Icon = isCollapsed ? PanelLeft : PanelLeftClose;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="Menú lateral"
          aria-expanded={!isCollapsed}
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`${TOGGLE_BUTTON_CLASS} ${isCollapsed ? "h-9 w-9" : "h-8 w-8 flex-shrink-0"}`}
        >
          <Icon className={isCollapsed ? "h-[18px] w-[18px]" : "h-4 w-4"} />
        </button>
      </TooltipTrigger>
      <TooltipContent side={isCollapsed ? "right" : "left"} sideOffset={isCollapsed ? 12 : 8} className={TOOLTIP_CLASS}>
        {action}
      </TooltipContent>
    </Tooltip>
  );
}

/** Mobile drawer only: closes it (the drawer is always expanded, so there is nothing to fold). */
function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      aria-label="Cerrar menú"
      onClick={onClose}
      className={`${TOGGLE_BUTTON_CLASS} h-8 w-8 flex-shrink-0`}
    >
      <X className="h-4 w-4" />
    </button>
  );
}

interface SidebarHeaderProps {
  /** Present in the mobile drawer: shows a close button instead of the fold toggle. */
  onClose?: () => void;
  /** Called when the brand link is followed (closes the drawer). */
  onNavigate?: () => void;
}

/** Sidebar top: the brand (hidden while folded) and the fold toggle (or the drawer's close button). */
export function SidebarHeader({ onClose, onNavigate }: SidebarHeaderProps) {
  const { isCollapsed } = useSidebar();

  return (
    <div
      className={`flex items-center shrink-0 h-16 border-b border-zinc-200/60 dark:border-white/[0.06] ${
        isCollapsed ? "justify-center px-2" : "justify-between px-4"
      }`}
    >
      {!isCollapsed && (
        <Link
          href="/dashboard"
          onClick={onNavigate}
          aria-label="OrderNow Superadmin, ir al inicio"
          className="min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background"
        >
          <BrandLogo size="md" caption="Superadmin" className="text-zinc-900 dark:text-white" />
        </Link>
      )}
      {onClose ? <CloseButton onClose={onClose} /> : <CollapseToggle />}
    </div>
  );
}
