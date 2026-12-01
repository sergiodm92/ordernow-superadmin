import { CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { GlassCard } from "@/components/common/GlassCard";

function StatSkeleton() {
  return (
    <GlassCard>
      <CardContent className="space-y-3 p-6">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-20" />
      </CardContent>
    </GlassCard>
  );
}

/** The shape of the detail page while it loads: header, the row of figures, the tabs and two cards. */
export function DetailSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-6">
      <span className="sr-only">Cargando el establecimiento…</span>
      <div aria-hidden="true" className="space-y-6">
        <Skeleton className="h-5 w-36" />
        <div className="space-y-2">
          <Skeleton className="h-9 w-full max-w-sm" />
          <Skeleton className="h-4 w-full max-w-xs" />
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => (
              <StatSkeleton key={index} />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <StatSkeleton />
            <StatSkeleton />
          </div>
        </div>
        <Skeleton className="h-10 w-full max-w-md rounded-lg" />
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((card) => (
            <GlassCard key={card}>
              <CardContent className="space-y-4 p-6">
                <Skeleton className="h-6 w-40" />
                {Array.from({ length: 5 }, (_, row) => (
                  <Skeleton key={row} className="h-4 w-full" />
                ))}
              </CardContent>
            </GlassCard>
          ))}
        </div>
      </div>
    </div>
  );
}
