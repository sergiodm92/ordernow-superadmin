"use client";

import { Suspense } from "react";
import { DetailSkeleton } from "@/modules/admin/components/establishments/detail/DetailSkeleton";
import { EstablishmentDetailScreen } from "@/modules/admin/components/establishments/detail/EstablishmentDetailScreen";

export default function EstablishmentDetailPage() {
  // useSearchParams (the tab lives in the URL) must sit under a Suspense boundary.
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <EstablishmentDetailScreen />
    </Suspense>
  );
}
