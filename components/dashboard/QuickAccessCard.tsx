import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { GLASS_CARD } from "@/components/common/GlassCard";
import { cn } from "@/lib/utils";

interface QuickAccessCardProps {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}

/** A link to one of the main sections: icon chip, name, a short description (up to two lines) and an arrow. */
export function QuickAccessCard({ href, icon: Icon, title, description }: QuickAccessCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        GLASS_CARD,
        "group flex items-center gap-4 border p-4 transition-[box-shadow,border-color] duration-200 ease-out-custom",
        "hover:border-brand/40 hover:shadow-md",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background"
      )}
    >
      <div className="rounded-xl bg-brand/10 p-2.5">
        <Icon className="h-5 w-5 text-brand" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-zinc-900 dark:text-white">{title}</p>
        <p className="line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">{description}</p>
      </div>
      <ArrowRight
        className="h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 ease-out-custom group-hover:translate-x-0.5 group-hover:text-brand dark:text-zinc-400"
        aria-hidden="true"
      />
    </Link>
  );
}
