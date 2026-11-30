import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Check } from 'lucide-react';

import { StatusPill, type StatusPillTone } from '@/components/common/StatusPill';

describe('StatusPill', () => {
  it('muestra el texto que recibe', () => {
    render(<StatusPill tone="success">Activo</StatusPill>);

    expect(screen.getByText('Activo')).toBeInTheDocument();
  });

  it('nunca se parte en dos líneas, ni en una columna angosta ("Email sin verificar")', () => {
    render(<StatusPill tone="warning">Email sin verificar</StatusPill>);

    expect(screen.getByText('Email sin verificar')).toHaveClass('whitespace-nowrap');
  });

  it('cada tono tiene su propio color y todos tienen variante oscura', () => {
    const tones: StatusPillTone[] = ['success', 'warning', 'danger', 'info', 'neutral'];
    const classes = tones.map((tone) => {
      const { unmount } = render(<StatusPill tone={tone}>{tone}</StatusPill>);
      const pill = screen.getByText(tone);
      expect(pill.className).toMatch(/dark:bg-/);
      expect(pill.className).toMatch(/dark:text-/);
      unmount();
      return pill.className;
    });

    expect(new Set(classes).size).toBe(tones.length);
  });

  it('dibuja el icono como decorativo, sin sumarlo al nombre accesible', () => {
    render(
      <StatusPill tone="success" icon={Check}>
        Verificado
      </StatusPill>
    );

    const pill = screen.getByText('Verificado');
    expect(pill.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(pill).toHaveTextContent(/^Verificado$/);
  });

  it('acepta clases extra sin perder el tono', () => {
    render(
      <StatusPill tone="danger" className="ml-2">
        Inactivo
      </StatusPill>
    );

    expect(screen.getByText('Inactivo')).toHaveClass('ml-2', 'text-red-800');
  });
});
