import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type InlineNoticeTone = "warning" | "info";

const TONE_CLASSES: Record<InlineNoticeTone, string> = {
  warning:
    "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200",
  info: "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300",
};

interface InlineNoticeProps {
  tone?: InlineNoticeTone;
  icon?: LucideIcon;
  /** `alert` announces the notice right away (a blocking condition); `status` waits for the reader; `note` is a plain aside. */
  role?: "alert" | "status" | "note";
  children: ReactNode;
  className?: string;
}

/** A short note inside a dialog or card: an amber warning or a neutral hint, with a dark variant. */
export const InlineNotice = ({ tone = "warning", icon: Icon, role = "status", children, className }: InlineNoticeProps) => (
  <div role={role} className={cn("flex items-start gap-2 rounded-lg border p-3 text-sm", TONE_CLASSES[tone], className)}>
    {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
    <div>{children}</div>
  </div>
);
