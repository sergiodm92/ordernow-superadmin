"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { safeHttpUrl } from "@/modules/admin/utils/establishmentDetail";
import { initialsOf } from "../utils/preview";

interface RestaurantAvatarProps {
  name: string;
  logoUrl: string | null;
  /** The owner has the app open right now: a green dot on the corner. */
  online?: boolean;
  className?: string;
}

/**
 * The restaurant's logo, or its two initials when it has none or the image does not load (the broken
 * `<img>` is dropped, never left as an empty box). Decorative: the name always sits next to it.
 */
export function RestaurantAvatar({ name, logoUrl, online = false, className }: RestaurantAvatarProps) {
  const src = safeHttpUrl(logoUrl);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && failedSrc !== src;

  return (
    <span aria-hidden="true" className={cn("relative inline-flex h-10 w-10 shrink-0", className)}>
      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-brand to-brand-secondary text-xs font-bold text-white">
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- the logo is the owner's URL, any host
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailedSrc(src)}
            className="h-full w-full bg-white object-cover dark:bg-zinc-900"
          />
        ) : (
          initialsOf(name)
        )}
      </span>
      {online && (
        <span
          data-testid="online-dot"
          className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-brand-success ring-2 ring-white dark:ring-zinc-950"
        />
      )}
    </span>
  );
}
