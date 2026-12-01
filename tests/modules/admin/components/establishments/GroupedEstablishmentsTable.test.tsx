import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AnchorHTMLAttributes, MouseEvent } from "react";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

// next/link outside the app router: an anchor that, like the real one, calls the caller's onClick first and then
// navigates by itself (here: records it), so a double navigation (the link AND the row) shows up as two calls.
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

import { GroupedEstablishmentsTable } from "@/modules/admin/components/establishments/GroupedEstablishmentsTable";
import { groupEstablishmentsByOwner } from "@/modules/admin/utils/establishmentGroups";
import { makeOverview, makeOverviewOwner } from "../../../../helpers/establishments";

const juan = makeOverviewOwner({ id: "owner-juan", firstName: "Juan", lastName: "Pérez", email: "juan@laparrilla.com" });
const maria = makeOverviewOwner({ id: "owner-maria", firstName: "María", lastName: "Gómez", email: "maria@cafecentral.com" });

const palermo = makeOverview({ id: 1, name: "Parrilla Palermo", address: "Calle 7 1234", owner: juan });
const recoleta = makeOverview({ id: 2, name: "Parrilla Recoleta", address: "Calle 9 55", owner: juan });
const cafe = makeOverview({ id: 4, name: "Café Central", address: "Av. Siempreviva 742", city: "Rosario", owner: maria });

const handlers = { onToggleGroup: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() };

const renderTable = (expanded: string[] = []) => {
  render(
    <GroupedEstablishmentsTable
      groups={groupEstablishmentsByOwner([palermo, recoleta, cafe])}
      expanded={new Set(expanded)}
      emptyState={<p>vacío</p>}
      {...handlers}
    />
  );
  return userEvent.setup();
};

const rowOf = (name: string) => screen.getByRole("row", { name: `Ver detalle de ${name}` });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GroupedEstablishmentsTable: abrir el detalle", () => {
  it("la fila de un establecimiento se anuncia como abrible y se puede enfocar", () => {
    renderTable();

    const row = rowOf("Café Central");
    expect(row).toHaveAttribute("tabindex", "0");
    expect(row).toHaveClass("cursor-pointer");
  });

  it("un clic en la fila abre el detalle del establecimiento", async () => {
    const ui = renderTable();

    await ui.click(within(rowOf("Café Central")).getByText(/Av\. Siempreviva 742/));

    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/dashboard/establishments/4");
  });

  it("un clic en una celda de cantidades también lo abre", async () => {
    const ui = renderTable();

    await ui.click(within(rowOf("Café Central")).getAllByRole("cell")[1]);

    expect(router.push).toHaveBeenCalledWith("/dashboard/establishments/4");
  });

  it("Enter con el foco en la fila lo abre", async () => {
    const ui = renderTable();
    rowOf("Café Central").focus();

    await ui.keyboard("{Enter}");

    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/dashboard/establishments/4");
  });

  it("la barra espaciadora con el foco en la fila lo abre", async () => {
    const ui = renderTable();
    rowOf("Café Central").focus();

    await ui.keyboard(" ");

    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/dashboard/establishments/4");
  });

  it("otra tecla en la fila no la abre", async () => {
    const ui = renderTable();
    rowOf("Café Central").focus();

    await ui.keyboard("a{Escape}{Tab}");

    expect(router.push).not.toHaveBeenCalled();
  });

  it("los establecimientos anidados bajo un dueño con varios también abren su detalle", async () => {
    const ui = renderTable(["owner-juan"]);

    await ui.click(within(rowOf("Parrilla Recoleta")).getByText(/Calle 9 55/));
    expect(router.push).toHaveBeenLastCalledWith("/dashboard/establishments/2");

    rowOf("Parrilla Palermo").focus();
    await ui.keyboard("{Enter}");
    expect(router.push).toHaveBeenLastCalledWith("/dashboard/establishments/1");
  });
});

describe("GroupedEstablishmentsTable: el nombre es un enlace", () => {
  it("es un enlace real a la página del detalle (abrir en otra pestaña, copiar el enlace)", () => {
    renderTable();

    expect(within(rowOf("Café Central")).getByRole("link", { name: "Café Central" })).toHaveAttribute("href", "/dashboard/establishments/4");
  });

  it("un clic en el enlace navega una sola vez: la fila no vuelve a navegar", async () => {
    const ui = renderTable();

    await ui.click(screen.getByRole("link", { name: "Café Central" }));

    expect(linkNavigation).toHaveBeenCalledTimes(1);
    expect(linkNavigation).toHaveBeenCalledWith("/dashboard/establishments/4");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("Enter sobre el enlace enfocado lo sigue, y la fila no lo trata como suyo", async () => {
    const ui = renderTable();
    screen.getByRole("link", { name: "Café Central" }).focus();

    await ui.keyboard("{Enter}");

    expect(linkNavigation).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("el enlace se alcanza con el tabulador después de la fila", async () => {
    const ui = renderTable();
    rowOf("Café Central").focus();

    await ui.tab();

    expect(screen.getByRole("link", { name: "Café Central" })).toHaveFocus();
  });
});

describe("GroupedEstablishmentsTable: lo que no abre el detalle", () => {
  it("editar llama a su acción y no navega", async () => {
    const ui = renderTable();

    await ui.click(screen.getByRole("button", { name: "Editar Café Central" }));

    expect(handlers.onEdit).toHaveBeenCalledTimes(1);
    expect(handlers.onEdit).toHaveBeenCalledWith(cafe);
    expect(router.push).not.toHaveBeenCalled();
    expect(linkNavigation).not.toHaveBeenCalled();
  });

  it("eliminar llama a su acción y no navega", async () => {
    const ui = renderTable();

    await ui.click(screen.getByRole("button", { name: "Eliminar Café Central" }));

    expect(handlers.onDelete).toHaveBeenCalledTimes(1);
    expect(handlers.onDelete).toHaveBeenCalledWith(cafe);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("Enter y espacio sobre un botón de acciones no navegan (el foco no está en la fila)", async () => {
    const ui = renderTable();

    screen.getByRole("button", { name: "Editar Café Central" }).focus();
    await ui.keyboard("{Enter}");
    screen.getByRole("button", { name: "Eliminar Café Central" }).focus();
    await ui.keyboard(" ");

    expect(handlers.onEdit).toHaveBeenCalledTimes(1);
    expect(handlers.onDelete).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("un clic en la celda de acciones, fuera de los botones, tampoco navega", async () => {
    const ui = renderTable();
    const actionsCell = within(rowOf("Café Central")).getAllByRole("cell").at(-1) as HTMLElement;

    await ui.click(actionsCell);

    expect(router.push).not.toHaveBeenCalled();
  });

  it("la fila de un dueño con varios establecimientos solo abre o cierra el grupo, sin navegar", async () => {
    const ui = renderTable();
    const groupRow = screen.getByRole("button", { name: "Establecimientos de Juan Pérez" }).closest("tr") as HTMLElement;

    await ui.click(within(groupRow).getByText("juan@laparrilla.com"));

    expect(handlers.onToggleGroup).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleGroup).toHaveBeenCalledWith("owner-juan");
    expect(router.push).not.toHaveBeenCalled();
    expect(groupRow).not.toHaveAttribute("tabindex");
    expect(within(groupRow).queryByRole("link")).not.toBeInTheDocument();
  });

  it("la flecha del grupo alterna una sola vez y no navega", async () => {
    const ui = renderTable();

    await ui.click(screen.getByRole("button", { name: "Establecimientos de Juan Pérez" }));

    expect(handlers.onToggleGroup).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("los establecimientos del grupo cerrado no se dibujan, así que no hay nada que abrir", () => {
    renderTable();

    expect(screen.queryByRole("row", { name: "Ver detalle de Parrilla Palermo" })).not.toBeInTheDocument();
  });
});
