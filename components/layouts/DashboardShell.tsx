"use client";

import { useCallback, useState } from "react";
import { useSidebar } from "@/contexts/SidebarContext";
import { SupportChatWatcher } from "@/modules/support-chat/components/SupportChatWatcher";
import { MobileDrawer } from "./MobileDrawer";
import { MobileHeader } from "./MobileHeader";
import { Sidebar } from "./Sidebar";

/**
 * The dashboard chrome: a fixed glass sidebar from `md` (260px, 72px folded), a top bar plus a
 * drawer below it, and the page content with the same padding everywhere. It also mounts the support
 * chat's toast watcher, once, so a message announces itself on whichever page the admin is.
 */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { isCollapsed } = useSidebar();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleMobileMenuChange = useCallback((open: boolean) => setIsMobileMenuOpen(open), []);
  const openMobileMenu = useCallback(() => setIsMobileMenuOpen(true), []);

  return (
    <div className="relative h-full min-h-screen bg-background">
      <SupportChatWatcher />
      <MobileHeader onOpenMenu={openMobileMenu} isMenuOpen={isMobileMenuOpen} />
      <MobileDrawer open={isMobileMenuOpen} onOpenChange={handleMobileMenuChange} />

      <aside
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 z-30
          bg-white/80 dark:bg-zinc-950/90 backdrop-blur-xl
          border-r border-zinc-200/60 dark:border-white/10
          shadow-[4px_0_24px_-2px_rgba(0,0,0,0.03)] dark:shadow-[4px_0_24px_-2px_rgba(0,0,0,0.4)]
          transition-[width] duration-300 ease-out-custom ${isCollapsed ? "md:w-[72px]" : "md:w-[260px]"}`}
      >
        <Sidebar />
      </aside>

      <main
        className={`min-h-screen transition-[padding] duration-300 ease-out-custom ${
          isCollapsed ? "md:pl-[72px]" : "md:pl-[260px]"
        }`}
      >
        <div className="p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}
