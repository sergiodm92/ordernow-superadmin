"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { safeHttpUrl } from "../../../utils/establishmentDetail";

interface SafeImageProps {
  /** What the owner uploaded: only an http(s) URL is ever drawn. */
  src: string | null | undefined;
  alt: string;
  className?: string;
}

/**
 * An image from a URL the owner provided. It renders nothing when the URL is not a safe http(s) one or the image
 * fails to load, so a dead link never leaves a broken-image box in the layout. The referrer is not sent.
 */
export function SafeImage({ src, alt, className }: SafeImageProps) {
  const safe = safeHttpUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!safe || failedSrc === safe) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element -- the URL is the owner's, any host: next/image would need every domain allowed
    <img
      src={safe}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(safe)}
      className={cn("bg-zinc-100 object-cover dark:bg-white/5", className)}
    />
  );
}
