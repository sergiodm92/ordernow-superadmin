'use client';

import { useTheme } from 'next-themes';
import { Toaster as Sonner } from 'sonner';

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = 'system' } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            'group toast group-[.toaster]:bg-white/80 group-[.toaster]:dark:bg-zinc-950/80 group-[.toaster]:backdrop-blur-md group-[.toaster]:text-foreground group-[.toaster]:border group-[.toaster]:border-zinc-200 group-[.toaster]:dark:border-white/10 group-[.toaster]:shadow-lg group-[.toaster]:rounded-lg',
          description: 'group-[.toast]:text-muted-foreground',
          actionButton:
            'group-[.toast]:bg-brand group-[.toast]:text-white group-[.toast]:rounded-md group-[.toast]:font-medium',
          cancelButton:
            'group-[.toast]:bg-zinc-100 group-[.toast]:dark:bg-zinc-800 group-[.toast]:text-muted-foreground group-[.toast]:rounded-md',
          success:
            'group-[.toaster]:!border-brand-success/30 group-[.toaster]:!text-brand-success group-[.toaster]:dark:!text-brand-success-light',
          error:
            'group-[.toaster]:!border-red-500/30 group-[.toaster]:!text-red-600 group-[.toaster]:dark:!text-red-400',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
