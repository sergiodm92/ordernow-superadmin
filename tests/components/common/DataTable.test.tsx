import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pencil } from 'lucide-react';

import { DataTable, RowActionButton, type DataTableColumn } from '@/components/common/DataTable';

interface Row {
  id: string;
  name: string;
  plan?: string | null;
}

const columns: DataTableColumn<Row>[] = [
  { key: 'name', label: 'Nombre' },
  { key: 'plan', label: 'Plan', render: (row) => row.plan ?? 'Sin plan' },
];
const data: Row[] = [
  { id: '1', name: 'Ana', plan: 'Pro' },
  { id: '2', name: 'Beto', plan: null },
];

describe('DataTable', () => {
  it('dibuja una tabla real: th en el encabezado y td en las filas', () => {
    render(<DataTable data={data} columns={columns} rowKey={(row) => row.id} />);

    expect(screen.getByRole('columnheader', { name: 'Nombre' })).toBeInTheDocument();
    expect(screen.getByText('Ana', { selector: 'td' })).toBeInTheDocument();
    expect(screen.getByText('Sin plan', { selector: 'td' })).toBeInTheDocument();
  });

  it('sin filas muestra el estado vacío', () => {
    render(<DataTable data={[]} columns={columns} rowKey={(row) => row.id} />);

    expect(screen.getByText('Sin resultados')).toBeInTheDocument();
  });

  it('acepta un estado vacío propio', () => {
    render(<DataTable data={[]} columns={columns} rowKey={(row) => row.id} emptyState={<p>No hay usuarios</p>} />);

    expect(screen.getByText('No hay usuarios')).toBeInTheDocument();
  });

  it('la fila clickeable se abre con clic y con Enter, pero no desde el botón de acciones', async () => {
    const onRowClick = vi.fn();
    const onEdit = vi.fn();
    render(
      <DataTable
        data={data}
        columns={columns}
        rowKey={(row) => row.id}
        onRowClick={onRowClick}
        rowLabel={(row) => `Ver el detalle de ${row.name}`}
        actions={(row) => <RowActionButton label={`Editar ${row.name}`} icon={Pencil} onClick={() => onEdit(row)} />}
      />
    );

    const row = screen.getByRole('row', { name: 'Ver el detalle de Ana' });
    await userEvent.click(within(row).getByText('Ana'));
    expect(onRowClick).toHaveBeenLastCalledWith(data[0]);

    row.focus();
    await userEvent.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledTimes(2);

    await userEvent.click(screen.getByRole('button', { name: 'Editar Ana' }));
    expect(onEdit).toHaveBeenCalledWith(data[0]);
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });
});

describe('DataTable: columna de acciones fija', () => {
  // jsdom no mide nada: se simula que el contenedor con scroll (el `div.overflow-auto` que dibuja Table)
  // mide `scrollWidth` de ancho dentro de una caja de `clientWidth`.
  const measure = ({ scrollWidth, clientWidth, scrollLeft = 0 }: { scrollWidth: number; clientWidth: number; scrollLeft?: number }) => {
    const isScroller = (element: HTMLElement) => element.classList.contains('overflow-auto');
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return isScroller(this) ? scrollWidth : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return isScroller(this) ? clientWidth : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'get').mockImplementation(function (this: HTMLElement) {
      return isScroller(this) ? scrollLeft : 0;
    });
  };

  const renderWithActions = () =>
    render(
      <DataTable
        data={data}
        columns={columns}
        rowKey={(row) => row.id}
        actions={(row) => <RowActionButton label={`Editar ${row.name}`} icon={Pencil} onClick={() => {}} />}
      />
    );

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('si la tabla entra en su caja, las acciones son una celda común (nada fijo, nada de sombra)', () => {
    measure({ scrollWidth: 400, clientWidth: 400 });
    renderWithActions();

    expect(screen.getByRole('columnheader', { name: 'Acciones' })).not.toHaveClass('sticky');
    expect(screen.getByRole('button', { name: 'Editar Ana' }).closest('td')).not.toHaveClass('sticky');
  });

  it('si es más ancha, el encabezado y las celdas de acciones quedan fijos a la derecha, con relleno sólido para tapar lo que pasa por debajo', () => {
    measure({ scrollWidth: 1000, clientWidth: 400 });
    renderWithActions();

    const head = screen.getByRole('columnheader', { name: 'Acciones' });
    const cell = screen.getByRole('button', { name: 'Editar Ana' }).closest('td')!;
    for (const element of [head, cell]) {
      expect(element).toHaveClass('sticky', 'right-0');
      expect(element.className).toMatch(/\bbg-white\b/);
      expect(element.className).toMatch(/dark:bg-zinc-800/);
    }
  });

  it('muestra la sombra del borde izquierdo mientras queda contenido oculto a la derecha, y la quita al llegar al final', () => {
    measure({ scrollWidth: 1000, clientWidth: 400, scrollLeft: 0 });
    const { unmount } = renderWithActions();
    expect(screen.getByRole('columnheader', { name: 'Acciones' }).className).toMatch(/shadow-\[/);
    unmount();
    vi.restoreAllMocks();

    measure({ scrollWidth: 1000, clientWidth: 400, scrollLeft: 600 });
    renderWithActions();
    expect(screen.getByRole('columnheader', { name: 'Acciones' })).toHaveClass('sticky');
    expect(screen.getByRole('columnheader', { name: 'Acciones' }).className).not.toMatch(/shadow-\[/);
  });
});
