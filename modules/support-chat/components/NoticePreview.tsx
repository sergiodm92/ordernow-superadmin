import { Info } from "lucide-react";
import { InlineNotice } from "@/components/common/InlineNotice";

interface NoticePreviewProps {
  /** The cleaned text of the draft (what the restaurants would get). */
  text: string;
  enabled: boolean;
}

const TITLE_ID = "support-notice-preview-title";

/**
 * "Así lo ven los restaurantes": the draft as the owner app renders it, a card with an icon and the plain text,
 * line breaks kept (`whitespace-pre-wrap`, no rich text). Turned off or empty, the restaurants get no card.
 */
export function NoticePreview({ text, enabled }: NoticePreviewProps) {
  const visible = enabled && text !== "";
  return (
    <section aria-labelledby={TITLE_ID} className="space-y-2">
      <h3 id={TITLE_ID} className="text-sm font-medium">
        Así lo ven los restaurantes
      </h3>
      {visible ? (
        <InlineNotice tone="info" icon={Info} role="note" className="text-sm">
          <p data-testid="notice-preview-text" className="whitespace-pre-wrap [overflow-wrap:anywhere]">
            {text}
          </p>
        </InlineNotice>
      ) : (
        <p className="rounded-lg border border-dashed border-zinc-300 px-3 py-2.5 text-sm text-zinc-500 dark:border-white/15 dark:text-zinc-400">
          {enabled ? "Todavía no escribiste el aviso: los restaurantes no ven nada." : "El aviso está desactivado: los restaurantes no ven nada."}
        </p>
      )}
    </section>
  );
}
