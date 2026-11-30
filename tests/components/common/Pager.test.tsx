import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Pager } from '@/components/common/Pager';

describe('Pager', () => {
  it('no dibuja nada con menos de 2 páginas', () => {
    const { container } = render(<Pager page={0} totalPages={1} onPageChange={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('muestra la página en base 1 aunque el prop sea base 0', () => {
    render(<Pager page={0} totalPages={5} onPageChange={vi.fn()} />);

    expect(screen.getByRole('navigation', { name: 'Paginación' })).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 5')).toBeInTheDocument();
  });

  it('en la primera página deshabilita Anterior y Siguiente pide la página 1', async () => {
    const onPageChange = vi.fn();
    render(<Pager page={0} totalPages={3} onPageChange={onPageChange} />);

    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('en la última página deshabilita Siguiente y Anterior pide la página previa', async () => {
    const onPageChange = vi.fn();
    render(<Pager page={2} totalPages={3} onPageChange={onPageChange} />);

    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('con disabled bloquea los dos botones', () => {
    render(<Pager page={1} totalPages={3} onPageChange={vi.fn()} disabled />);

    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  });
});
