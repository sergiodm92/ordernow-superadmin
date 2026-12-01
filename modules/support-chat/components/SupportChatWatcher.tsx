"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAdminUnreadRows } from "../hooks/useSupportQueries";
import { useOpenThreadStore } from "../store/openThread";
import { createToastTracker, nextAnnouncement, type Announcement } from "../utils/toastTracker";

export const TOAST_DURATION_MS = 10_000;
export const OPEN_CHAT_ACTION = "Abrir el chat";

/** Mounted once in the dashboard shell: tells the admin about messages that arrive while they are not looking at that conversation. */
export function SupportChatWatcher() {
  const router = useRouter();
  const { data: rows } = useAdminUnreadRows();
  const tracker = useRef(createToastTracker());

  useEffect(() => {
    if (!rows) return;
    const openId = useOpenThreadStore.getState().establishmentId;
    const { state, announcement } = nextAnnouncement(tracker.current, rows, openId);
    tracker.current = state;
    if (announcement) announce(announcement, (url) => router.push(url));
  }, [rows, router]);

  return null;
}

const announce = (announcement: Announcement, open: (url: string) => void) => {
  if (announcement.kind === "single") {
    toast.info(`Mensaje de ${announcement.establishmentName}`, {
      id: `support-chat:${announcement.establishmentId}:${announcement.messageId}`,
      description: announcement.preview || undefined,
      duration: TOAST_DURATION_MS,
      action: { label: OPEN_CHAT_ACTION, onClick: () => open(`/dashboard/chat?restaurante=${announcement.establishmentId}`) },
    });
    return;
  }
  toast.info(`Tenés ${announcement.count} mensajes nuevos de restaurantes`, {
    id: `support-chat:many:${announcement.messageId}`,
    duration: TOAST_DURATION_MS,
    action: { label: OPEN_CHAT_ACTION, onClick: () => open("/dashboard/chat") },
  });
};
