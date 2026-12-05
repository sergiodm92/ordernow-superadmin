"use client";

import { Suspense } from "react";
import { PaymentClaimsScreen } from "@/modules/billing/components/PaymentClaimsScreen";

// useSearchParams (`?restaurante=<id>` filters by one restaurant) needs a Suspense boundary above it.
export default function PaymentClaimsPage() {
  return (
    <Suspense fallback={null}>
      <PaymentClaimsScreen />
    </Suspense>
  );
}
