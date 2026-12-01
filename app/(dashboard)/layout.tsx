"use client";

import { useEffect } from "react";
import { DashboardShell } from "@/components/layouts/DashboardShell";
import { SidebarProvider } from "@/contexts/SidebarContext";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { SupportRealtimeProvider } from "@/modules/support-chat/hooks/useSupportRealtime";
import { AppProvider } from "@/providers/AppProvider";
import { useLoadingStore } from "@/store/loading";

function DashboardGate({ children }: { children: React.ReactNode }) {
  const { isAuthorized } = useRequireAuth();
  const { showLoading, hideLoading } = useLoadingStore();

  // The overlay covers the (empty) page only while the session is being checked or the redirect to /login runs.
  useEffect(() => {
    if (!isAuthorized) {
      showLoading("Verificando permisos...");
    }
    return () => hideLoading();
  }, [isAuthorized, showLoading, hideLoading]);

  if (!isAuthorized) {
    return null;
  }

  // The socket opens once the session is checked, and stays open across the dashboard's pages.
  return (
    <SupportRealtimeProvider>
      <DashboardShell>{children}</DashboardShell>
    </SupportRealtimeProvider>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppProvider>
      <SidebarProvider>
        <DashboardGate>{children}</DashboardGate>
      </SidebarProvider>
    </AppProvider>
  );
}
