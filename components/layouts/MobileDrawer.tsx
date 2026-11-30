"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { SidebarProvider } from "@/contexts/SidebarContext";
import { Sidebar } from "./Sidebar";

/** Matches Tailwind's `md`: from this width the fixed sidebar replaces the drawer. */
const DESKTOP_QUERY = "(min-width: 768px)";

interface MobileDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Left navigation drawer for small screens. It is a Radix dialog on purpose: Escape, the focus trap,
 * returning focus to the menu button and the body scroll lock come with it. On top of that it
 * closes on route change and when the screen grows to desktop width.
 */
export function MobileDrawer({ open, onOpenChange }: MobileDrawerProps) {
  const pathname = usePathname();

  // Following a link (or the browser's back button) closes the drawer.
  useEffect(() => {
    onOpenChange(false);
  }, [pathname, onOpenChange]);

  // Rotating a tablet or resizing the window to desktop width leaves no drawer to show.
  useEffect(() => {
    if (!open || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(DESKTOP_QUERY);
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) onOpenChange(false);
    };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, [open, onOpenChange]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm md:hidden
            data-[state=open]:animate-in data-[state=closed]:animate-out
            data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0
            data-[state=open]:duration-300 data-[state=closed]:duration-200"
        />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 w-[280px] md:hidden
            bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl
            border-r border-zinc-200/60 dark:border-white/10
            shadow-[4px_0_24px_-2px_rgba(0,0,0,0.08)] dark:shadow-[4px_0_24px_-2px_rgba(0,0,0,0.5)]
            outline-none ease-drawer
            data-[state=open]:animate-in data-[state=closed]:animate-out
            data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left
            data-[state=open]:duration-300 data-[state=closed]:duration-200"
        >
          <DialogPrimitive.Title className="sr-only">Menú de navegación</DialogPrimitive.Title>
          {/* Its own provider: the drawer is always expanded, whatever the desktop sidebar is doing. */}
          <SidebarProvider>
            <Sidebar
              showNotificationBell={false}
              onNavigate={() => onOpenChange(false)}
              onClose={() => onOpenChange(false)}
            />
          </SidebarProvider>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
