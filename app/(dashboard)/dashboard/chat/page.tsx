"use client";

import { Suspense } from "react";
import { SupportChatScreen } from "@/modules/support-chat/components/SupportChatScreen";

// useSearchParams (the open restaurant is `?restaurante=<id>`) needs a Suspense boundary above it.
export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <SupportChatScreen />
    </Suspense>
  );
}
