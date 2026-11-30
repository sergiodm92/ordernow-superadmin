import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { BreakableEmail } from '@/components/common/BreakableEmail';

describe('BreakableEmail', () => {
  it('agrega un punto de corte justo después de la @, sin sumar ningún carácter al texto', () => {
    const { container } = render(<p><BreakableEmail email="lucia.fernandez@ejemplo.com" /></p>);

    expect(container.querySelector('wbr')).not.toBeNull();
    // Copiar o buscar el texto sigue viendo la dirección tal cual
    expect(container.textContent).toBe('lucia.fernandez@ejemplo.com');
    expect(screen.getByText('lucia.fernandez@ejemplo.com')).toBeInTheDocument();
  });

  it('lo que no parece un email se muestra tal cual', () => {
    const { container } = render(<p><BreakableEmail email="sin-arroba" /></p>);

    expect(container.querySelector('wbr')).toBeNull();
    expect(container.textContent).toBe('sin-arroba');
  });
});
