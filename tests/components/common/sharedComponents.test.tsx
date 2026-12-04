import { describe, expect, it, vi } from 'vitest';
import { configure, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Users } from 'lucide-react';

import { ErrorState } from '@/components/common/ErrorState';
import { FilterBar } from '@/components/common/FilterBar';
import { FormDialog } from '@/components/common/FormDialog';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';

// Los diálogos de Radix en jsdom, en frío o con la máquina cargada, tardan más de 1 s.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

describe('PageHeader', () => {
  it('dibuja un h1, el subtítulo y las acciones', () => {
    render(<PageHeader title="Usuarios" subtitle="Todos los usuarios" actions={<button>Nuevo usuario</button>} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Usuarios' })).toBeInTheDocument();
    expect(screen.getByText('Todos los usuarios')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo usuario' })).toBeInTheDocument();
  });
});

describe('StatCard', () => {
  it('muestra la cifra y el subtítulo', () => {
    render(<StatCard icon={Users} label="Usuarios" value={42} subtitle="+3 esta semana" subtitleTone="up" />);

    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('+3 esta semana')).toHaveClass('text-green-700');
  });

  it('mientras carga reemplaza la cifra por un esqueleto', () => {
    render(<StatCard icon={Users} label="Usuarios" value={42} isLoading />);

    expect(screen.queryByText('42')).not.toBeInTheDocument();
    expect(screen.getByTestId('stat-card-skeleton')).toBeInTheDocument();
    expect(screen.getByText('Usuarios')).toBeInTheDocument();
  });

  it('si la cifra no se pudo leer muestra "—" (nunca un 0 inventado) y ofrece Reintentar', async () => {
    const onRetry = vi.fn();
    render(<StatCard icon={Users} label="Usuarios" value={0} subtitle="Cuentas" isError onRetry={onRetry} />);

    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.queryByText('Cuentas')).not.toBeInTheDocument();
    expect(screen.getByText('No se pudo cargar.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('el esqueleto de carga gana sobre el error (un reintento en curso no muestra el fallo anterior)', () => {
    render(<StatCard icon={Users} label="Usuarios" value={0} isLoading isError />);

    expect(screen.getByTestId('stat-card-skeleton')).toBeInTheDocument();
    expect(screen.queryByText('No se pudo cargar.')).not.toBeInTheDocument();
  });
});

describe('ErrorState', () => {
  it('ofrece Reintentar solo si hay con qué reintentar', async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<ErrorState message="No se pudo cargar" onRetry={onRetry} />);

    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<ErrorState message="No se pudo cargar" />);
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });
});

describe('FilterBar', () => {
  it('avisa lo que se escribe en la búsqueda', async () => {
    const onSearchChange = vi.fn();
    render(<FilterBar searchValue="" onSearchChange={onSearchChange} searchPlaceholder="Buscar usuarios" />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Buscar usuarios' }), 'a');

    expect(onSearchChange).toHaveBeenCalledWith('a');
  });

  it('muestra Limpiar solo con búsqueda o filtro activos y lo limpia', async () => {
    const onClear = vi.fn();
    const props = {
      onSearchChange: vi.fn(),
      onClear,
      filters: [{ key: 'role', label: 'Rol', value: '', onChange: vi.fn(), options: [{ value: 'admin', label: 'Admin' }] }],
    };
    const { rerender } = render(<FilterBar searchValue="" {...props} />);
    expect(screen.queryByRole('button', { name: 'Limpiar' })).not.toBeInTheDocument();

    rerender(<FilterBar searchValue="ana" {...props} />);
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

describe('FilterBar: sin búsqueda', () => {
  it('sin onSearchChange no dibuja el cuadro de búsqueda y deja los filtros (una lista que el backend no puede buscar)', () => {
    render(
      <FilterBar filters={[{ key: 'status', label: 'Estado', value: '', onChange: vi.fn(), options: [{ value: 'a', label: 'A' }] }]} />
    );

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Estado' })).toBeInTheDocument();
  });

  it('childrenActive muestra Limpiar aunque ningún select ni búsqueda tengan valor', async () => {
    const onClear = vi.fn();
    const { rerender } = render(<FilterBar onClear={onClear}><span>otro control</span></FilterBar>);
    expect(screen.queryByRole('button', { name: 'Limpiar' })).not.toBeInTheDocument();

    rerender(<FilterBar onClear={onClear} childrenActive><span>otro control</span></FilterBar>);
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

describe('FilterBar: aspecto', () => {
  it('el ícono de la lupa va por encima del input (el blur del input lo tapaba en modo claro) y es legible', () => {
    const { container } = render(<FilterBar searchValue="" onSearchChange={vi.fn()} />);

    const icon = container.querySelector('svg')!;
    expect(icon).toHaveClass('z-10', 'pointer-events-none');
    expect(icon.getAttribute('class')).toMatch(/text-zinc-500/);
    expect(icon.getAttribute('class')).not.toMatch(/(?<!dark:)text-zinc-400/);
  });

  it('el borde de los campos es visible sobre blanco', () => {
    render(<FilterBar searchValue="" onSearchChange={vi.fn()} searchPlaceholder="Buscar" />);

    expect(screen.getByPlaceholderText('Buscar').className).toMatch(/border-zinc-300/);
  });

  it('el desplegable es lo bastante ancho para "Todas las características" sin cortarlo', () => {
    render(
      <FilterBar
        searchValue=""
        onSearchChange={vi.fn()}
        filters={[
          { key: 'feature', label: 'Filtrar por característica', value: '', onChange: vi.fn(), allLabel: 'Todas las características', options: [] },
        ]}
      />
    );

    expect(screen.getByRole('combobox', { name: 'Filtrar por característica' })).toHaveClass('sm:w-[230px]');
    expect(screen.getByRole('combobox', { name: 'Filtrar por característica' })).toHaveTextContent('Todas las características');
  });
});

describe('FormDialog', () => {
  const renderDialog = (props: Partial<React.ComponentProps<typeof FormDialog>> = {}) => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const onOpenChange = vi.fn();
    render(
      <FormDialog open onOpenChange={onOpenChange} title="Nuevo usuario" onSubmit={onSubmit} {...props}>
        <input aria-label="Nombre" />
      </FormDialog>
    );
    return { onSubmit, onOpenChange };
  };

  it('envía el formulario con el botón principal y se cierra con Cancelar', async () => {
    const { onSubmit, onOpenChange } = renderDialog({ submitLabel: 'Crear' });

    expect(screen.getByRole('dialog', { name: 'Nuevo usuario' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('mientras envía bloquea los botones', () => {
    renderDialog({ isSubmitting: true });

    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  });
});

describe('StatCard: hint', () => {
  it('sin hint el título es texto simple, no un botón', () => {
    render(<StatCard icon={Users} label="Usuarios" value={42} />);

    expect(screen.queryByRole('button', { name: 'Usuarios' })).not.toBeInTheDocument();
    expect(screen.getByText('Usuarios')).toBeInTheDocument();
  });

  it('con hint el título es enfocable y su definición queda disponible para los lectores de pantalla', () => {
    render(<StatCard icon={Users} label="Usuarios" value={42} hint="Empleados con cuenta." />);

    expect(screen.getByRole('button', { name: 'Usuarios' })).toHaveAccessibleDescription('Empleados con cuenta.');
  });

  it('con hint, el foco del teclado muestra la definición en un tooltip', async () => {
    const user = userEvent.setup();
    render(<StatCard icon={Users} label="Usuarios" value={42} hint="Empleados con cuenta." />);

    await user.tab();

    expect(screen.getByRole('button', { name: 'Usuarios' })).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Empleados con cuenta.');
  });
});
