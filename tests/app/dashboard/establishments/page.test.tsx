import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const service = vi.hoisted(() => ({
  getEstablishmentsService: vi.fn(),
  getEstablishmentService: vi.fn(),
  getEstablishmentsOverviewService: vi.fn(),
  createEstablishmentService: vi.fn(),
  updateEstablishmentService: vi.fn(),
  deleteEstablishmentService: vi.fn(),
}));
vi.mock("@/modules/admin/services/establishmentService", () => service);

// The owner picker of the create dialog searches users
const users = vi.hoisted(() => ({ getUsersPageService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...users,
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// The rows open the detail page: they need the app router, which does not exist in jsdom.
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import EstablishmentsPage from "@/app/(dashboard)/dashboard/establishments/page";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import type { EstablishmentOverview, IEstablishment } from "@/modules/admin/types/establishment";
import { makeOverview, makeOverviewOwner } from "../../../helpers/establishments";
import { makeCodedAxiosError } from "../../../helpers/rbac";
import { makeAdminUser } from "../../../helpers/users";

const juan = makeOverviewOwner({ id: "owner-juan", firstName: "Juan", lastName: "Pérez", email: "juan@laparrilla.com" });
const maria = makeOverviewOwner({ id: "owner-maria", firstName: "María", lastName: "Gómez", email: "maria@cafecentral.com" });
const lucas = makeOverviewOwner({ id: "owner-lucas", firstName: "Lucas", lastName: "Ruiz", email: "lucas@elrincon.com" });

const palermo = makeOverview({
  id: 1,
  name: "Parrilla Palermo",
  address: "Calle 7 1234",
  city: "La Plata",
  owner: juan,
  counts: { users: 2, tables: 10, products: 100, menus: 1, categories: 5 },
});
const recoleta = makeOverview({
  id: 2,
  name: "Parrilla Recoleta",
  owner: juan,
  counts: { users: 3, tables: 0, products: 250, menus: 2, categories: 7 },
});
const belgrano = makeOverview({
  id: 3,
  name: "Parrilla Belgrano",
  owner: juan,
  counts: { users: 0, tables: 4, products: 0, menus: 1, categories: 1 },
});
const cafeCentral = makeOverview({
  id: 4,
  name: "Café Central",
  city: "Rosario",
  owner: maria,
  counts: { users: 1, tables: 8, products: 40, menus: 1, categories: 3 },
});
const cafeNorte = makeOverview({
  id: 5,
  name: "Café Norte",
  city: "Rosario",
  owner: maria,
  counts: { users: 2, tables: 6, products: 20, menus: 1, categories: 2 },
});
const rincon = makeOverview({
  id: 6,
  name: "El Rincón",
  city: "Tandil",
  address: "Belgrano 450",
  phone: "+54-249-4444444",
  email: "hola@elrincon.com",
  owner: lucas,
  counts: { users: 0, tables: 5, products: 12, menus: 1, categories: 2 },
});

let overviewRows: EstablishmentOverview[];

/** The full record the edit form is opened with (GET /establishments/{id}). */
const fullRecord = (overview: EstablishmentOverview) =>
  ({
    id: overview.id,
    name: overview.name,
    country: "Argentina",
    state: "Buenos Aires",
    city: overview.city,
    address: overview.address,
    phone: overview.phone,
    email: overview.email,
    userOwnerId: overview.owner?.id ?? "",
  }) as IEstablishment;

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EstablishmentsPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

/** The toggle button of an owner group. */
const toggleOf = (ownerName: string) => screen.getByRole("button", { name: `Establecimientos de ${ownerName}` });

const rowOf = (element: HTMLElement) => element.closest("tr") as HTMLElement;

/** The text of the figures of a row, in column order (users, tables, products, menus, categories). */
const figuresOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .slice(1, 6)
    .map((cell) => cell.textContent);

const confirmDelete = async (ui: ReturnType<typeof userEvent.setup>, name: string) => {
  await ui.click(screen.getByRole("button", { name: `Eliminar ${name}` }));
  await ui.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Eliminar" }));
};

const historyError = () =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 409,
    statusText: "Conflict",
    headers: {},
    config: {} as never,
    data: {
      code: "ESTABLISHMENT_HAS_HISTORY",
      message: "Establishment has history and can't be deleted (3 orders)",
    },
  });

beforeEach(() => {
  vi.clearAllMocks();
  useEstablishmentsStore.setState({ establishments: [] });
  overviewRows = [palermo, recoleta, belgrano, cafeCentral, cafeNorte, rincon];
  service.getEstablishmentsOverviewService.mockImplementation(async () => overviewRows);
  service.getEstablishmentService.mockImplementation(async (id: number) =>
    fullRecord(overviewRows.find((row) => row.id === id) as EstablishmentOverview)
  );
  service.deleteEstablishmentService.mockResolvedValue(undefined);
});

describe("EstablishmentsPage: agrupado por propietario", () => {
  it("dibuja el encabezado, la acción de crear y los grupos colapsados por defecto", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Establecimientos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo establecimiento" })).toBeInTheDocument();
    expect(await screen.findByText("Juan Pérez")).toBeInTheDocument();

    expect(toggleOf("Juan Pérez")).toHaveAttribute("aria-expanded", "false");
    expect(toggleOf("María Gómez")).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("3 establecimientos")).toBeInTheDocument();
    expect(screen.getByText("2 establecimientos")).toBeInTheDocument();
    expect(screen.getByText("juan@laparrilla.com")).toBeInTheDocument();
    // Los establecimientos de un grupo no se dibujan hasta abrirlo
    expect(screen.queryByText("Parrilla Palermo")).not.toBeInTheDocument();
    expect(screen.queryByText("Café Central")).not.toBeInTheDocument();
  });

  it("la tabla tiene el encabezado de propietario/establecimiento, los cinco conteos y las acciones", async () => {
    renderPage();
    await screen.findByText("Juan Pérez");

    const names = screen.getAllByRole("columnheader").map((header) => header.textContent);

    expect(names).toEqual([
      "Propietario / Establecimiento",
      expect.stringContaining("Usuarios"),
      expect.stringContaining("Mesas"),
      expect.stringContaining("Productos"),
      expect.stringContaining("Menús"),
      expect.stringContaining("Categorías"),
      "Acciones",
    ]);
  });

  it("la fila del grupo muestra la suma de sus establecimientos y no tiene acciones de editar ni eliminar", async () => {
    renderPage();
    await screen.findByText("Juan Pérez");

    const groupRow = rowOf(toggleOf("Juan Pérez"));

    // Juan: 2+3+0 usuarios, 10+0+4 mesas, 100+250+0 productos, 1+2+1 menús, 5+7+1 categorías
    expect(figuresOf(groupRow)).toEqual(["5", "14", "350", "4", "13"]);
    expect(within(groupRow).queryByRole("button", { name: /^(Editar|Eliminar)/ })).not.toBeInTheDocument();
  });

  it("abrir un grupo muestra sus establecimientos con sus conteos, y la suma coincide con ellos", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");

    await ui.click(toggleOf("Juan Pérez"));

    expect(toggleOf("Juan Pérez")).toHaveAttribute("aria-expanded", "true");
    const nested = [palermo, recoleta, belgrano].map((establishment) => rowOf(screen.getByText(establishment.name)));
    expect(nested.map(figuresOf)).toEqual([
      ["2", "10", "100", "1", "5"],
      ["3", "0", "250", "2", "7"],
      ["0", "4", "0", "1", "1"],
    ]);
    const summed = [0, 1, 2, 3, 4].map((column) =>
      nested.reduce((total, row) => total + Number(figuresOf(row)[column]), 0)
    );
    expect(figuresOf(rowOf(toggleOf("Juan Pérez")))).toEqual(summed.map(String));
    // los de otro propietario siguen cerrados
    expect(screen.queryByText("Café Central")).not.toBeInTheDocument();
  });

  it("cada establecimiento anidado muestra dirección y ciudad, teléfono y email, y sus acciones", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");

    await ui.click(toggleOf("Juan Pérez"));

    const row = rowOf(screen.getByText("Parrilla Palermo"));
    expect(within(row).getByText("Calle 7 1234 · La Plata")).toBeInTheDocument();
    expect(within(row).getByText("+54-221-4567890 · contacto@laparrilla.com")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Editar Parrilla Palermo" })).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Eliminar Parrilla Palermo" })).toBeInTheDocument();
  });

  it("el botón del grupo apunta con aria-controls a las filas anidadas y vuelve a cerrarlas", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");
    const toggle = toggleOf("Juan Pérez");

    await ui.click(toggle);
    const controlled = (toggle.getAttribute("aria-controls") ?? "").split(" ");
    expect(controlled).toEqual(["establishment-row-1", "establishment-row-2", "establishment-row-3"]);
    controlled.forEach((id) => expect(document.getElementById(id)).toBeInTheDocument());

    await ui.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Parrilla Palermo")).not.toBeInTheDocument();
  });

  it("se abre y se cierra con el teclado (Enter y Espacio)", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");
    const toggle = toggleOf("Juan Pérez");

    toggle.focus();
    await ui.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await ui.keyboard(" ");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("un clic en la fila también abre el grupo, y el clic en el botón no lo cambia dos veces", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");
    const toggle = toggleOf("Juan Pérez");

    await ui.click(screen.getByText("juan@laparrilla.com"));
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    await ui.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("un propietario con un solo establecimiento es una fila plana: sin botón de abrir, con el dueño en una línea tenue", async () => {
    renderPage();
    await screen.findByText("El Rincón");

    expect(screen.queryByRole("button", { name: "Establecimientos de Lucas Ruiz" })).not.toBeInTheDocument();
    const row = rowOf(screen.getByText("El Rincón"));
    expect(within(row).queryByRole("button", { expanded: false })).not.toBeInTheDocument();
    expect(within(row).queryByRole("button", { expanded: true })).not.toBeInTheDocument();
    expect(within(row).getByText("Belgrano 450 · Tandil")).toBeInTheDocument();
    expect(within(row).getByText("+54-249-4444444 · hola@elrincon.com")).toBeInTheDocument();
    expect(within(row).getByText("Dueño: Lucas Ruiz · lucas@elrincon.com")).toBeInTheDocument();
    expect(figuresOf(row)).toEqual(["0", "5", "12", "1", "2"]);
    expect(within(row).getByRole("button", { name: "Editar El Rincón" })).toBeInTheDocument();
  });

  it("un cero se muestra como 0, atenuado, y no como un guion", async () => {
    renderPage();
    await screen.findByText("El Rincón");

    const zero = within(rowOf(screen.getByText("El Rincón"))).getAllByRole("cell")[1];

    expect(zero).toHaveTextContent("0");
    expect(zero).toHaveClass("text-zinc-500");
  });

  it("un propietario sin nombre se muestra por su email, sin repetirlo", async () => {
    overviewRows = [
      makeOverview({
        id: 9,
        name: "Local solo email",
        owner: makeOverviewOwner({ id: "owner-x", firstName: null, lastName: null, email: "solo@email.com" }),
      }),
    ];
    renderPage();

    const row = rowOf(await screen.findByText("Local solo email"));

    expect(within(row).getByText("Dueño: solo@email.com")).toBeInTheDocument();
  });

  it("los establecimientos sin propietario forman el grupo 'Sin propietario', que se abre como cualquier otro", async () => {
    overviewRows = [
      cafeCentral,
      makeOverview({ id: 20, name: "Local huérfano", owner: null, counts: { users: 0, tables: 2, products: 3, menus: 1, categories: 1 } }),
    ];
    const ui = renderPage();

    expect(await screen.findByText("Sin propietario")).toBeInTheDocument();
    expect(screen.getByText("1 establecimiento")).toBeInTheDocument();
    expect(screen.queryByText("Local huérfano")).not.toBeInTheDocument();

    await ui.click(toggleOf("Sin propietario"));

    expect(screen.getByText("Local huérfano")).toBeInTheDocument();
  });
});

describe("EstablishmentsPage: abrir y cerrar todo", () => {
  it("Expandir todo abre cada grupo y Contraer todo los cierra", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");

    await ui.click(screen.getByRole("button", { name: "Expandir todo" }));

    expect(toggleOf("Juan Pérez")).toHaveAttribute("aria-expanded", "true");
    expect(toggleOf("María Gómez")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Parrilla Belgrano")).toBeInTheDocument();
    expect(screen.getByText("Café Norte")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expandir todo" })).toBeDisabled();

    await ui.click(screen.getByRole("button", { name: "Contraer todo" }));

    expect(toggleOf("Juan Pérez")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Parrilla Belgrano")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Contraer todo" })).toBeDisabled();
  });

  it("sin ningún grupo expandible no aparecen los botones", async () => {
    overviewRows = [cafeCentral, rincon];
    renderPage();
    await screen.findByText("Café Central");

    expect(screen.queryByRole("button", { name: "Expandir todo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Contraer todo" })).not.toBeInTheDocument();
  });
});

describe("EstablishmentsPage: búsqueda", () => {
  it("filtra por propietario y la fila del grupo suma todos sus establecimientos", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");

    await ui.type(screen.getByRole("textbox", { name: /Buscar/ }), "maría");

    expect(screen.queryByText("Juan Pérez")).not.toBeInTheDocument();
    expect(screen.queryByText("El Rincón")).not.toBeInTheDocument();
    expect(figuresOf(rowOf(toggleOf("María Gómez")))).toEqual(["3", "14", "60", "2", "5"]);
  });

  it("filtra por un dato del establecimiento: si queda uno solo de ese propietario, sale como fila plana con su propia cuenta", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");

    await ui.type(screen.getByRole("textbox", { name: /Buscar/ }), "recoleta");

    expect(screen.queryByRole("button", { name: "Establecimientos de Juan Pérez" })).not.toBeInTheDocument();
    const row = rowOf(screen.getByText("Parrilla Recoleta"));
    expect(figuresOf(row)).toEqual(["3", "0", "250", "2", "7"]);
    expect(within(row).getByText(/Dueño: Juan Pérez/)).toBeInTheDocument();
    expect(screen.queryByText("Café Central")).not.toBeInTheDocument();
  });

  it("no distingue mayúsculas ni tildes", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");

    await ui.type(screen.getByRole("textbox", { name: /Buscar/ }), "TANDIL");

    expect(screen.getByText("El Rincón")).toBeInTheDocument();
    expect(screen.queryByText("Juan Pérez")).not.toBeInTheDocument();
  });

  it("sin coincidencias muestra 'Sin resultados' y Limpiar devuelve la lista", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");

    await ui.type(screen.getByRole("textbox", { name: /Buscar/ }), "zzz");

    expect(await screen.findByText("Ningún propietario ni establecimiento coincide con la búsqueda.")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Limpiar" }));

    expect(await screen.findByText("Juan Pérez")).toBeInTheDocument();
    expect(screen.getByText("El Rincón")).toBeInTheDocument();
  });

  it("buscar no cierra los grupos que ya estaban abiertos", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");
    await ui.click(toggleOf("Juan Pérez"));

    await ui.type(screen.getByRole("textbox", { name: /Buscar/ }), "parrilla");

    expect(toggleOf("Juan Pérez")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Parrilla Palermo")).toBeInTheDocument();
  });
});

describe("EstablishmentsPage: encabezados de los conteos", () => {
  it("el tooltip de un conteo explica qué cuenta, con el mouse", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");

    await ui.hover(screen.getByRole("button", { name: "Usuarios" }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Empleados activos con cuenta de usuario. No se cuenta al propietario."
    );
    // Escape closes it, as for any tooltip
    await ui.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("el encabezado es un botón que se alcanza con Tab y su tooltip se abre con el foco del teclado", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");

    const menus = screen.getByRole("button", { name: "Menús" });
    for (let step = 0; step < 20 && document.activeElement !== menus; step++) await ui.tab();

    expect(menus).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Menús del establecimiento, incluido el menú por defecto.");
  });

  it("la definición de cada conteo está también como descripción accesible del encabezado", async () => {
    renderPage();
    await screen.findByText("Juan Pérez");

    expect(screen.getByRole("button", { name: "Productos" })).toHaveAccessibleDescription(
      "Productos del catálogo (simples y combos), estén disponibles o no."
    );
    expect(screen.getByRole("button", { name: "Categorías" })).toHaveAccessibleDescription(
      "Categorías del establecimiento, incluida la categoría por defecto."
    );
  });
});

describe("EstablishmentsPage: estados", () => {
  it("sin establecimientos muestra un estado vacío con la acción de crear", async () => {
    overviewRows = [];
    renderPage();

    expect(await screen.findByText("Todavía no hay establecimientos creados.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Nuevo establecimiento" })).toHaveLength(2);
    expect(screen.queryByRole("textbox", { name: /Buscar/ })).not.toBeInTheDocument();
  });

  it("si la carga falla muestra el error con Reintentar, sin un toast propio (ya lo muestra el interceptor)", async () => {
    service.getEstablishmentsOverviewService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los establecimientos.")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Juan Pérez")).toBeInTheDocument();
  });

  it("mientras carga muestra filas de carga y no el estado vacío", async () => {
    service.getEstablishmentsOverviewService.mockImplementation(() => new Promise(() => {}));
    renderPage();

    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("Todavía no hay establecimientos creados.")).not.toBeInTheDocument();
  });
});

describe("EstablishmentsPage: editar", () => {
  it("Editar pide el registro completo y abre el diálogo con sus datos (país y estado incluidos)", async () => {
    const ui = renderPage();
    await screen.findByText("El Rincón");

    await ui.click(screen.getByRole("button", { name: "Editar El Rincón" }));

    const dialog = await screen.findByRole("dialog");
    expect(service.getEstablishmentService).toHaveBeenCalledWith(6);
    expect(within(dialog).getByRole("heading", { name: "Editar establecimiento" })).toBeInTheDocument();
    expect(within(dialog).getByPlaceholderText("Nombre del establecimiento")).toHaveValue("El Rincón");
    expect(within(dialog).getByPlaceholderText("Ciudad")).toHaveValue("Tandil");
  });

  it("un establecimiento anidado también se edita", async () => {
    const ui = renderPage();
    await screen.findByText("Juan Pérez");
    await ui.click(toggleOf("Juan Pérez"));

    await ui.click(screen.getByRole("button", { name: "Editar Parrilla Recoleta" }));

    expect(service.getEstablishmentService).toHaveBeenCalledWith(2);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("si el registro no se puede cargar no abre el diálogo y la fila puede volver a editarse", async () => {
    service.getEstablishmentService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();
    await screen.findByText("El Rincón");

    await ui.click(screen.getByRole("button", { name: "Editar El Rincón" }));

    await waitFor(() => expect(service.getEstablishmentService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Editar El Rincón" })).toBeEnabled());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("al guardar una edición no manda userOwnerId (el backend lo rechaza con un 400), ni siquiera en uno sin propietario", async () => {
    overviewRows = [makeOverview({ id: 12, name: "La Parrilla de Juan", owner: null })];
    service.updateEstablishmentService.mockResolvedValue({ ...fullRecord(overviewRows[0]), name: "La Parrilla 2" });
    const ui = renderPage();
    await ui.click(await screen.findByRole("button", { name: "Establecimientos de Sin propietario" }));

    await ui.click(await screen.findByRole("button", { name: "Editar La Parrilla de Juan" }));
    const dialog = await screen.findByRole("dialog");
    await ui.click(within(dialog).getByRole("button", { name: "Actualizar" }));

    await waitFor(() => expect(service.updateEstablishmentService).toHaveBeenCalledTimes(1));
    const [id, payload] = service.updateEstablishmentService.mock.calls[0];
    expect(id).toBe(12);
    expect(payload).not.toHaveProperty("userOwnerId");
  });

  it("al guardar la edición vuelve a pedir el resumen, para que la tabla muestre el cambio", async () => {
    service.updateEstablishmentService.mockImplementation(async (id: number) => {
      overviewRows = overviewRows.map((row) => (row.id === id ? { ...row, name: "El Rincón Nuevo" } : row));
      return fullRecord(overviewRows.find((row) => row.id === id) as EstablishmentOverview);
    });
    const ui = renderPage();
    await screen.findByText("El Rincón");

    await ui.click(screen.getByRole("button", { name: "Editar El Rincón" }));
    await ui.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Actualizar" }));

    expect(await screen.findByText("El Rincón Nuevo")).toBeInTheDocument();
    expect(service.getEstablishmentsOverviewService).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith("Establecimiento actualizado");
  });
});

describe("EstablishmentsPage: eliminar", () => {
  it("pide confirmación en un diálogo y no borra hasta confirmar", async () => {
    const ui = renderPage();
    await screen.findByText("El Rincón");

    await ui.click(screen.getByRole("button", { name: "Eliminar El Rincón" }));

    expect(await screen.findByRole("alertdialog")).toHaveTextContent("El Rincón");
    expect(service.deleteEstablishmentService).not.toHaveBeenCalled();
  });

  it("al confirmar lo borra, vuelve a pedir el resumen, lo saca de la lista, avisa una sola vez y cierra", async () => {
    service.deleteEstablishmentService.mockImplementation(async (id: number) => {
      overviewRows = overviewRows.filter((row) => row.id !== id);
    });
    const ui = renderPage();
    await screen.findByText("El Rincón");

    await confirmDelete(ui, "El Rincón");

    await waitFor(() => expect(service.deleteEstablishmentService).toHaveBeenCalledWith(6));
    await waitFor(() => expect(screen.queryByText("El Rincón")).not.toBeInTheDocument());
    expect(service.getEstablishmentsOverviewService).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Establecimiento eliminado");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("borrar un establecimiento anidado deja al propietario con uno solo: pasa a fila plana", async () => {
    service.deleteEstablishmentService.mockImplementation(async (id: number) => {
      overviewRows = overviewRows.filter((row) => row.id !== id);
    });
    const ui = renderPage();
    await screen.findByText("María Gómez");
    await ui.click(toggleOf("María Gómez"));

    await confirmDelete(ui, "Café Norte");

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Establecimientos de María Gómez" })).not.toBeInTheDocument()
    );
    expect(screen.getByText("Café Central")).toBeInTheDocument();
    expect(screen.queryByText("Café Norte")).not.toBeInTheDocument();
  });

  it("si tiene historial (409 ESTABLISHMENT_HAS_HISTORY) explica por qué en español, una sola vez, y no lo quita de la lista", async () => {
    service.deleteEstablishmentService.mockRejectedValue(historyError());
    const ui = renderPage();
    await screen.findByText("El Rincón");

    await confirmDelete(ui, "El Rincón");

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("No se puede eliminar: el establecimiento tiene pedidos, pagos u otro historial.")
    );
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByText("El Rincón")).toBeInTheDocument();
    expect(service.getEstablishmentsOverviewService).toHaveBeenCalledTimes(1);
  });

  it("otro error del backend se muestra con su mensaje, una sola vez", async () => {
    service.deleteEstablishmentService.mockRejectedValue(
      new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 403,
        statusText: "Forbidden",
        headers: {},
        config: {} as never,
        data: { message: "No tiene permiso para eliminar este establecimiento" },
      })
    );
    const ui = renderPage();
    await screen.findByText("El Rincón");

    await confirmDelete(ui, "El Rincón");

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No tiene permiso para eliminar este establecimiento"));
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});

describe("EstablishmentsPage: crear un establecimiento para un dueño", () => {
  // Juan (ROLE_ADMIN) already owns three in the overview. makeAdminUser is a ROLE_ADMIN.
  const juanUser = makeAdminUser({ id: "owner-juan", firstName: "Juan", lastName: "Pérez", email: "juan@laparrilla.com" });
  const JUAN = "Juan Pérez (juan@laparrilla.com)";
  const created = { id: 99, name: "Nuevo Local" } as IEstablishment;

  const field = (placeholder: string) => screen.getByPlaceholderText(placeholder);

  const openAndFill = async (ui: ReturnType<typeof userEvent.setup>) => {
    await screen.findByText("Juan Pérez");
    await ui.click(screen.getByRole("button", { name: "Nuevo establecimiento" }));
    const dialog = await screen.findByRole("dialog");
    await ui.click(within(dialog).getByRole("combobox"));
    await ui.click(await screen.findByText(JUAN));
    await ui.type(field("Nombre del establecimiento"), "Nuevo Local");
    await ui.type(field("País"), "Argentina");
    await ui.type(field("Estado"), "Buenos Aires");
    await ui.type(field("Ciudad"), "La Plata");
    await ui.type(field("Dirección"), "Calle 7 1234");
    await ui.type(field("Teléfono"), "221 456 7890");
    await ui.type(field("Email"), "nuevo@local.com");
    return dialog;
  };

  beforeEach(() => {
    users.getUsersPageService.mockResolvedValue({ data: [juanUser], total: 1, page: 1, size: 20 });
  });

  it("si el dueño ya tiene los establecimientos que su rol permite avisa debajo del propietario y deja el diálogo abierto", async () => {
    service.createEstablishmentService.mockRejectedValue(
      makeCodedAxiosError(409, "ESTABLISHMENT_LIMIT_REQUIRES_MULTI_ADMIN", "limit", { ownedEstablishments: 3 })
    );
    const ui = renderPage();
    const dialog = await openAndFill(ui);

    // Before submitting, the overview already tells the admin that Juan owns three
    expect(await within(dialog).findByRole("status")).toHaveTextContent("Este dueño ya tiene 3 establecimientos y su rol es Administrador");

    const overviewCallsBeforeSubmit = service.getEstablishmentsOverviewService.mock.calls.length;
    await ui.click(within(dialog).getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(service.createEstablishmentService).toHaveBeenCalledTimes(1));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Este dueño ya tiene 3 establecimientos y su rol es Administrador");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(field("Nombre del establecimiento")).toHaveValue("Nuevo Local");
    // One message: the inline one. The hook did not toast and a refused create refreshed nothing.
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(service.getEstablishmentsOverviewService).toHaveBeenCalledTimes(overviewCallsBeforeSubmit);
  });

  it("crear con éxito manda el cuerpo con el propietario, avisa, vuelve a pedir el resumen y cierra el diálogo", async () => {
    service.createEstablishmentService.mockResolvedValue(created);
    overviewRows = [];
    const ui = renderPage();
    await screen.findByText("Sin establecimientos");
    await ui.click(screen.getAllByRole("button", { name: "Nuevo establecimiento" })[0]);
    const dialog = await screen.findByRole("dialog");
    await ui.click(within(dialog).getByRole("combobox"));
    await ui.click(await screen.findByText(JUAN));
    await ui.type(field("Nombre del establecimiento"), "Nuevo Local");
    await ui.type(field("País"), "Argentina");
    await ui.type(field("Estado"), "Buenos Aires");
    await ui.type(field("Ciudad"), "La Plata");
    await ui.type(field("Dirección"), "Calle 7 1234");
    await ui.type(field("Teléfono"), "221 456 7890");
    await ui.type(field("Email"), "nuevo@local.com");

    const overviewCallsBeforeSubmit = service.getEstablishmentsOverviewService.mock.calls.length;
    await ui.click(within(dialog).getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(service.createEstablishmentService).toHaveBeenCalledTimes(1));
    expect(service.createEstablishmentService.mock.calls[0][0]).toMatchObject({
      name: "Nuevo Local",
      phone: "2214567890",
      userOwnerId: "owner-juan",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Establecimiento creado");
    expect(screen.queryByText(/Este dueño ya tiene/)).not.toBeInTheDocument();
    await waitFor(() => expect(service.getEstablishmentsOverviewService).toHaveBeenCalledTimes(overviewCallsBeforeSubmit + 1));
  });

  it("otro error al crear no muestra el aviso del límite y deja el diálogo abierto para reintentar", async () => {
    service.createEstablishmentService.mockRejectedValue(
      makeCodedAxiosError(400, "VALIDATION_ERROR", "Establishment with this name already exists")
    );
    const ui = renderPage();
    const dialog = await openAndFill(ui);

    await ui.click(within(dialog).getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(service.createEstablishmentService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Crear" })).toBeEnabled());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(field("Nombre del establecimiento")).toHaveValue("Nuevo Local");
  });
});
