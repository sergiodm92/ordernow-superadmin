"use client";

import { Fragment, type ComponentType } from "react";
import { usePathname } from "next/navigation";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { InitialsAvatar } from "@/components/common/InitialsAvatar";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { useSidebar } from "@/contexts/SidebarContext";
import { useAuthStore } from "@/modules/auth/store/auth";
import { useLogout } from "@/modules/auth/hooks/useLogout";
import { PaymentClaimsNavButton } from "@/modules/billing/components/PaymentClaimsNavButton";
import { ContactMessagesNavButton } from "@/modules/contact-messages/components/ContactMessagesNavButton";
import { DemosNavButton } from "@/modules/demo-bookings/components/DemosNavButton";
import { NotificationBell } from "@/modules/notifications/components/NotificationBell";
import { SupportChatNavButton } from "@/modules/support-chat/components/SupportChatNavButton";
import { SidebarHeader } from "./SidebarHeader";
import { SidebarLogoutButton } from "./SidebarLogoutButton";
import { SidebarNavButton, type SidebarNavButtonProps } from "./SidebarNavButton";
import { NAV_SECTIONS, isNavItemActive, type NavItem } from "./navigation";
import { USER_ROLE_LABEL, getUserDisplayName, getUserInitials } from "./sidebarProfile";

interface SidebarProps {
  /** Mobile drawer only: closes it. Replaces the fold toggle with a close button. */
  onClose?: () => void;
  /** Called after following any link (closes the mobile drawer). */
  onNavigate?: () => void;
  /** The mobile drawer leaves the bell to the mobile header (a popover cannot open sideways there). */
  showNotificationBell?: boolean;
}

/** The items with a live counter: each badge has its own component, which asks the backend for its number. */
const BADGE_NAV_BUTTONS: Record<NonNullable<NavItem["badge"]>, ComponentType<Omit<SidebarNavButtonProps, "badge" | "badgeLabel">>> = {
  "support-chat": SupportChatNavButton,
  "payment-claims": PaymentClaimsNavButton,
  "contact-messages": ContactMessagesNavButton,
  "demo-bookings": DemosNavButton,
};

const ICON_BUTTON_CLASS =
  "text-muted-foreground hover:bg-brand/10 hover:text-brand dark:hover:bg-brand/10 dark:hover:text-brand-light";

/** Navigation, tools, the logged-in user and logout. The width is set by the wrapper (desktop) or the drawer. */
export function Sidebar({ onClose, onNavigate, showNotificationBell = true }: SidebarProps) {
  const pathname = usePathname();
  const { isCollapsed } = useSidebar();
  const user = useAuthStore((state) => state.user);
  const { logout, isLoggingOut } = useLogout();

  const displayName = getUserDisplayName(user);
  const initials = getUserInitials(user);

  return (
    <TooltipProvider delayDuration={0}>
      <div className="flex h-full w-full flex-col overflow-hidden">
        <SidebarHeader onClose={onClose} onNavigate={onNavigate} />

        <nav
          aria-label="Navegación principal"
          className={`flex-1 overflow-y-auto overflow-x-hidden py-3 ${isCollapsed ? "px-[14px]" : "px-3"}`}
        >
          {NAV_SECTIONS.map((section, index) => (
            <Fragment key={section.label}>
              {isCollapsed ? (
                index > 0 && <div aria-hidden="true" className="mx-2 my-3 h-px bg-zinc-200/60 dark:bg-white/[0.06]" />
              ) : (
                <p
                  className={`px-3 mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400 ${
                    index > 0 ? "mt-5" : ""
                  }`}
                >
                  {section.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const NavButton = item.badge ? BADGE_NAV_BUTTONS[item.badge] : SidebarNavButton;
                  return (
                    <li key={item.href}>
                      <NavButton
                        label={item.label}
                        href={item.href}
                        icon={item.icon}
                        isActive={isNavItemActive(pathname, item.href)}
                        onNavigate={onNavigate}
                      />
                    </li>
                  );
                })}
              </ul>
            </Fragment>
          ))}
        </nav>

        <div className="shrink-0 border-t border-zinc-200/60 dark:border-white/[0.06] p-3 space-y-1">
          <div className={isCollapsed ? "flex flex-col items-center gap-1" : "flex items-center gap-1 px-1"}>
            {showNotificationBell && (
              <NotificationBell side="right" align="end" className={ICON_BUTTON_CLASS} />
            )}
            <ThemeToggle className={ICON_BUTTON_CLASS} />
          </div>

          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  role="img"
                  tabIndex={0}
                  aria-label={`${displayName}, ${USER_ROLE_LABEL}`}
                  className="flex items-center justify-center rounded-xl py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <InitialsAvatar initials={initials} />
                </div>
              </TooltipTrigger>
              <TooltipContent
                side="right"
                sideOffset={12}
                className="rounded-lg border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium shadow-lg"
              >
                {displayName}
              </TooltipContent>
            </Tooltip>
          ) : (
            <div className="flex items-center gap-3 px-3 py-2">
              <InitialsAvatar initials={initials} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium text-zinc-900 dark:text-white">{displayName}</span>
                <span className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{USER_ROLE_LABEL}</span>
              </div>
            </div>
          )}

          <SidebarLogoutButton onClick={logout} isPending={isLoggingOut} />
        </div>
      </div>
    </TooltipProvider>
  );
}
