"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { useSidebar } from "@/contexts/SidebarContext";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export interface SidebarNavButtonProps {
  label: string;
  href: string;
  icon: LucideIcon;
  isActive: boolean;
  /** Called when the link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
  /** Counter badge (unread notifications...). Folded, it floats over the icon. */
  badge?: ReactNode;
  /** What the badge says in words ("3 conversaciones sin leer"). Folded, the link's name is its aria-label, which hides the badge: this joins it. */
  badgeLabel?: string;
}

/** One sidebar item. A real link (keyboard, middle click), and folded its name moves to a tooltip. */
export function SidebarNavButton({ label, href, icon: Icon, isActive, onNavigate, badge, badgeLabel }: SidebarNavButtonProps) {
  const { isCollapsed } = useSidebar();

  const link = (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      aria-label={isCollapsed ? (badgeLabel ? `${label}, ${badgeLabel}` : label) : undefined}
      className={`group/nav relative flex items-center gap-3 rounded-xl text-[13px] font-medium
        transition-[color,background-color,box-shadow] duration-200 ease-out-custom
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background
        ${isCollapsed ? "justify-center mx-auto w-10 h-10" : "w-full px-3 py-2"}
        ${
          isActive
            ? `bg-gradient-to-r from-brand/15 to-brand-secondary/10
               dark:from-brand/20 dark:to-brand-secondary/10
               text-brand-dark dark:text-brand-lighter
               shadow-[inset_0_0_0_1px_hsl(var(--brand)/0.2)]`
            : `text-zinc-600 dark:text-zinc-400
               hover:bg-zinc-100 dark:hover:bg-white/5
               hover:text-zinc-900 dark:hover:text-zinc-200`
        }`}
    >
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-gradient-to-b from-brand to-brand-secondary"
        />
      )}
      <Icon
        aria-hidden="true"
        className={`h-[18px] w-[18px] flex-shrink-0 transition-colors duration-200
          ${isActive ? "text-brand-hover dark:text-brand-light" : "group-hover/nav:text-zinc-700 dark:group-hover/nav:text-zinc-300"}`}
      />
      {!isCollapsed && <span className="truncate">{label}</span>}
      {badge && (isCollapsed ? <span className="absolute -right-1 -top-1">{badge}</span> : <span className="ml-auto">{badge}</span>)}
    </Link>
  );

  if (!isCollapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent
        side="right"
        sideOffset={12}
        className="rounded-lg border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium shadow-lg"
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
