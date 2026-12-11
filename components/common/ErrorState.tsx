import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ErrorStateProps {
  message: string;
  /** Shows the "Reintentar" button when given. */
  onRetry?: () => void;
  retryLabel?: string;
  /** `card`: a short line inside a stat card; `panel` (default): a centered block inside a big card or page. */
  size?: 'card' | 'panel';
  className?: string;
}

/** A read that failed: message and, when it can be retried, an outline "Reintentar" button. */
export const ErrorState = ({ message, onRetry, retryLabel = 'Reintentar', size = 'panel', className }: ErrorStateProps) => (
  <div
    role="status"
    className={cn(
      size === 'card'
        ? 'flex flex-col items-start gap-2'
        : 'flex flex-col items-center justify-center gap-3 px-4 py-12 text-center',
      className
    )}
  >
    <p className="flex items-center gap-1.5 text-sm text-zinc-500 dark:text-zinc-400">
      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
    {onRetry && (
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        {retryLabel}
      </Button>
    )}
  </div>
);
