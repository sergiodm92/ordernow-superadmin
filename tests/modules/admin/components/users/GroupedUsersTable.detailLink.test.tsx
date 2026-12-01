import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AnchorHTMLAttributes, MouseEvent } from "react";

// next/link outside the app router: an anchor that calls the caller's onClick first and then "navigates" (records it).
const linkNavigation = vi.hoisted(() => vi.fn());
vi.mock("next/link", () => ({
  default: ({ href, onClick, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        event.preventDefault();
        linkNavigation(href);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

import { GroupedUsersTable, type UnassignedGroupData } from "@/modules/admin/components/users/GroupedUsersTable";
import { buildMemberGroups } from "@/modules/admin/utils/establishmentMembers";
import { makeMember, makeOverviewWithMembers, makeOwnerMember } from "../../../../helpers/establishments";

const groups = buildMemberGroups([
  makeOverviewWithMembers({ id: 12, name: "La Parrilla de Juan", members: [makeOwnerMember(), makeMember()] }),
  makeOverviewWithMembers({ id: 34, name: "Café Central", members: [makeOwnerMember({ id: "m-maria", firstName: "María", lastName: "Gómez" })] }),
]);

const unassigned: UnassignedGroupData = {
  users: [],
  total: 0,
  isLoading: false,
  isError: false,
  onRetry: vi.fn(),
  page: 0,
  totalPages: 1,
  onPageChange: vi.fn(),
  emptyMessage: "Todas las cuentas pertenecen a un establecimiento.",
};

const onToggleGroup = vi.fn();

const renderTable = () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <GroupedUsersTable
        groups={groups}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        emptyState={<p>vacío</p>}
        isOpen={() => false}
        onToggleGroup={onToggleGroup}
        unassigned={unassigned}
        plans={[]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onChangeRole={vi.fn()}
      />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GroupedUsersTable: «Ver detalle» de cada establecimiento", () => {
  it("cada grupo de establecimiento tiene un enlace a su página, con el nombre en la etiqueta", () => {
    renderTable();

    expect(screen.getByRole("link", { name: "Ver detalle de La Parrilla de Juan" })).toHaveAttribute("href", "/dashboard/establishments/12");
    expect(screen.getByRole("link", { name: "Ver detalle de Café Central" })).toHaveAttribute("href", "/dashboard/establishments/34");
  });

  it("el grupo «Sin establecimiento» no tiene enlace: no es un establecimiento", () => {
    renderTable();

    const row = screen.getByRole("button", { name: "Usuarios sin establecimiento" }).closest("tr") as HTMLElement;
    expect(within(row).queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("el enlace navega y no abre ni cierra el grupo", async () => {
    const ui = renderTable();

    await ui.click(screen.getByRole("link", { name: "Ver detalle de La Parrilla de Juan" }));

    expect(linkNavigation).toHaveBeenCalledTimes(1);
    expect(linkNavigation).toHaveBeenCalledWith("/dashboard/establishments/12");
    expect(onToggleGroup).not.toHaveBeenCalled();
  });

  it("un clic en el resto de la fila sigue alternando el grupo, sin navegar", async () => {
    const ui = renderTable();
    const row = screen.getByRole("button", { name: "Usuarios de La Parrilla de Juan" }).closest("tr") as HTMLElement;

    await ui.click(within(row).getByText("La Parrilla de Juan"));

    expect(onToggleGroup).toHaveBeenCalledTimes(1);
    expect(onToggleGroup).toHaveBeenCalledWith("establishment-12");
    expect(linkNavigation).not.toHaveBeenCalled();
  });

  it("la flecha del grupo sigue alternando una sola vez", async () => {
    const ui = renderTable();

    await ui.click(screen.getByRole("button", { name: "Usuarios de Café Central" }));

    expect(onToggleGroup).toHaveBeenCalledTimes(1);
    expect(linkNavigation).not.toHaveBeenCalled();
  });

  it("el enlace se alcanza con el teclado y se sigue con Enter, sin alternar el grupo", async () => {
    const ui = renderTable();
    screen.getByRole("link", { name: "Ver detalle de Café Central" }).focus();

    await ui.keyboard("{Enter}");

    expect(linkNavigation).toHaveBeenCalledWith("/dashboard/establishments/34");
    expect(onToggleGroup).not.toHaveBeenCalled();
  });
});
