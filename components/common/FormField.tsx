import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  /** Id of the label, for a control that is a group (`aria-labelledby`) and so has nothing to point `htmlFor` at. */
  labelId?: string;
  error?: string;
  /** Id of the error paragraph, so the control can point to it with aria-describedby. */
  errorId?: string;
  children: React.ReactNode;
  className?: string;
}

/** Label + control + error message (announced with role="alert"). For forms that do not use the `ui/form` helpers. */
export const FormField = ({ label, htmlFor, labelId, error, errorId, children, className }: FormFieldProps) => (
  <div className={cn('space-y-2', className)}>
    <Label id={labelId} htmlFor={htmlFor} className="text-sm font-medium">
      {label}
    </Label>
    {children}
    {error && (
      <p id={errorId} role="alert" className="text-sm text-red-500">
        {error}
      </p>
    )}
  </div>
);
