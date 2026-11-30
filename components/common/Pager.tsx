import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PagerProps {
  /** 0-based, like the backend. */
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  className?: string;
}

/** Previous / next with the page count (no button per page). Renders nothing below 2 pages. */
export const Pager = ({ page, totalPages, onPageChange, disabled, className }: PagerProps) => {
  if (totalPages < 2) return null;

  return (
    <nav aria-label="Paginación" className={cn('mt-4 flex items-center justify-between text-sm text-muted-foreground', className)}>
      <Button variant="outline" size="sm" onClick={() => onPageChange(page - 1)} disabled={disabled || page <= 0}>
        Anterior
      </Button>
      <span>
        Página {page + 1} de {totalPages}
      </span>
      <Button variant="outline" size="sm" onClick={() => onPageChange(page + 1)} disabled={disabled || page + 1 >= totalPages}>
        Siguiente
      </Button>
    </nav>
  );
};
