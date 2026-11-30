import { describe, expect, it, vi } from 'vitest';
import { configure, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ConfirmDialog } from '@/components/common/ConfirmDialog';

// Los diálogos de Radix en jsdom, en frío o con la máquina cargada, tardan más de 1 s.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const renderDialog = (props: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) => {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title="¿Eliminar el plan?"
      description="No se puede deshacer."
      onConfirm={onConfirm}
      {...props}
    />
  );
  return { onConfirm, onOpenChange };
};

describe('ConfirmDialog', () => {
  it('muestra el título y la descripción', () => {
    renderDialog();

    expect(screen.getByRole('alertdialog', { name: '¿Eliminar el plan?' })).toBeInTheDocument();
    expect(screen.getByText('No se puede deshacer.')).toBeInTheDocument();
  });

  it('al confirmar llama a onConfirm y NO se cierra solo', async () => {
    const { onConfirm, onOpenChange } = renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('Cancelar pide cerrar sin confirmar', async () => {
    const { onConfirm, onOpenChange } = renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('mientras corre la operación queda abierto, con los botones bloqueados y un spinner', async () => {
    const { onConfirm, onOpenChange } = renderDialog({ isLoading: true, confirmLabel: 'Eliminar' });

    const confirm = screen.getByRole('button', { name: 'Eliminar' });
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAttribute('aria-busy', 'true');
    expect(confirm.querySelector('svg.animate-spin')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();

    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('la variante destructiva pinta el botón de rojo', () => {
    renderDialog({ destructive: true, confirmLabel: 'Eliminar' });

    expect(screen.getByRole('button', { name: 'Eliminar' })).toHaveClass('bg-destructive');
  });

  it('sin la variante destructiva el botón es el principal', () => {
    renderDialog({ confirmLabel: 'Aceptar' });

    expect(screen.getByRole('button', { name: 'Aceptar' })).not.toHaveClass('bg-destructive');
  });
});
