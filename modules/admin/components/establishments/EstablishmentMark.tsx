import { Building2 } from "lucide-react";

/** A square building icon: marks an establishment, as the avatar marks an owner. Decorative (the name sits next to it). */
export function EstablishmentMark() {
  return (
    <div
      aria-hidden="true"
      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-dark dark:bg-brand/15 dark:text-brand-lighter"
    >
      <Building2 className="h-4 w-4" />
    </div>
  );
}
