import { beforeEach, describe, expect, it, vi } from "vitest";
import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Con los diálogos de Radix en jsdom, en frío o con la máquina cargada, 1 s de espera se queda corto.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5000 });

const users = vi.hoisted(() => ({ getUsersPageService: vi.fn(), getUserByIdService: vi.fn() }));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...users,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { EstablishmentDialog } from "@/modules/admin/components/establishments/EstablishmentDialog";
import type { IEstablishment } from "@/modules/admin/types/establishment";
import { makeAdminUser } from "../../../../helpers/users";

const owner = makeAdminUser({ id: "owner-1", firstName: "Ana", lastName: "García", email: "ana@example.com" });
const otherOwner = makeAdminUser({ id: "owner-2", firstName: "Beto", lastName: "Pérez", email: "beto@example.com" });
const usersPage = (data = [owner, otherOwner]) => ({ data, total: data.length, page: 1, size: 20 });

const establishment: IEstablishment = {
  id: 12,
  name: "La Parrilla de Juan",
  country: "Argentina",
  state: "Buenos Aires",
  city: "La Plata",
  address: "Calle 7 1234",
  phone: "+54-221-4567890",
  email: "contacto@laparrilla.com",
  userOwnerId: "owner-1",
} as IEstablishment;

const onOpenChange = vi.fn();
const onSubmit = vi.fn();

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const dialog = (props: Partial<React.ComponentProps<typeof EstablishmentDialog>> = {}) => (
  <QueryClientProvider client={client}>
    <EstablishmentDialog open mode="create" onOpenChange={onOpenChange} onSubmit={onSubmit} {...props} />
  </QueryClientProvider>
);

const field = (placeholder: string) => screen.getByPlaceholderText(placeholder) as HTMLInputElement;

beforeEach(() => {
  vi.clearAllMocks();
  client.clear();
  onSubmit.mockResolvedValue(undefined);
  users.getUsersPageService.mockResolvedValue(usersPage());
  users.getUserByIdService.mockResolvedValue(owner);
});

describe("EstablishmentDialog: valores al editar", () => {
  it("abre en modo edición con los valores actuales del establecimiento", () => {
    render(dialog({ mode: "edit", establishment }));

    expect(field("Nombre del establecimiento")).toHaveValue("La Parrilla de Juan");
    expect(field("País")).toHaveValue("Argentina");
    expect(field("Estado")).toHaveValue("Buenos Aires");
    expect(field("Ciudad")).toHaveValue("La Plata");
    expect(field("Dirección")).toHaveValue("Calle 7 1234");
    expect(field("Teléfono")).toHaveValue("+54-221-4567890");
    expect(field("Email")).toHaveValue("contacto@laparrilla.com");
  });

  it("carga los valores aunque el diálogo ya estuviera montado sin establecimiento (la página lo monta siempre)", () => {
    const { rerender } = render(dialog({ open: false }));

    rerender(dialog({ mode: "edit", establishment }));

    expect(field("Nombre del establecimiento")).toHaveValue("La Parrilla de Juan");
    expect(field("Email")).toHaveValue("contacto@laparrilla.com");
  });

  it("cambia a los valores de otro establecimiento cuando se edita otro", () => {
    const { rerender } = render(dialog({ mode: "edit", establishment }));

    rerender(dialog({ mode: "edit", establishment: { ...establishment, id: 13, name: "El Rincón", city: "Tandil" } }));

    expect(field("Nombre del establecimiento")).toHaveValue("El Rincón");
    expect(field("Ciudad")).toHaveValue("Tandil");
  });

  it("al crear después de editar, el formulario vuelve vacío", () => {
    const { rerender } = render(dialog({ mode: "edit", establishment }));

    rerender(dialog({ mode: "create" }));

    expect(field("Nombre del establecimiento")).toHaveValue("");
    expect(field("Email")).toHaveValue("");
  });
});

describe("EstablishmentDialog: propietario", () => {
  it("no deja cambiar el propietario al editar: el backend rechaza userOwnerId en el PUT", () => {
    render(dialog({ mode: "edit", establishment }));

    expect(screen.getByRole("combobox")).toBeDisabled();
  });

  it("al crear sí deja elegir el propietario", () => {
    render(dialog());

    expect(screen.getByRole("combobox")).toBeEnabled();
  });

  it("al editar muestra el propietario actual aunque no esté entre los primeros usuarios: lo pide por id", async () => {
    render(dialog({ mode: "edit", establishment }));

    expect(await screen.findByText("Ana García (ana@example.com)")).toBeInTheDocument();
    expect(users.getUserByIdService).toHaveBeenCalledWith("owner-1");
    // Y no pidió la lista: el selector está deshabilitado y cerrado
    expect(users.getUsersPageService).not.toHaveBeenCalled();
  });

  // El backend devuelve '' en un establecimiento sin propietario, y el selector está deshabilitado al
  // editar: exigirlo ahí dejaba ese establecimiento imposible de editar.
  it("un establecimiento sin propietario se puede editar: el propietario solo es obligatorio al crear", async () => {
    const ui = userEvent.setup();
    render(dialog({ mode: "edit", establishment: { ...establishment, userOwnerId: "" } }));

    expect(screen.getByRole("combobox")).toHaveTextContent("Sin propietario");
    await ui.click(screen.getByRole("button", { name: "Actualizar" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("El propietario es requerido")).not.toBeInTheDocument();
  });

  it("al crear sin elegir propietario no se manda y lo pide", async () => {
    const ui = userEvent.setup();
    render(dialog({ mode: "create" }));
    await ui.type(field("Nombre del establecimiento"), "Local");
    await ui.type(field("País"), "Argentina");
    await ui.type(field("Estado"), "Buenos Aires");
    await ui.type(field("Ciudad"), "La Plata");
    await ui.type(field("Dirección"), "Calle 7");
    await ui.type(field("Teléfono"), "2214567890");
    await ui.type(field("Email"), "local@local.com");

    await ui.click(screen.getByRole("button", { name: "Crear" }));

    expect(await screen.findByText("El propietario es requerido")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("busca en el servidor mientras se escribe, no entre unos pocos usuarios ya cargados", async () => {
    const ui = userEvent.setup();
    render(dialog());

    await ui.click(screen.getByRole("combobox"));
    await waitFor(() => expect(users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 20, query: "" }));

    users.getUsersPageService.mockResolvedValue(usersPage([otherOwner]));
    await ui.type(screen.getByPlaceholderText("Buscar por nombre o email..."), "bet");

    await waitFor(() => expect(users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 20, query: "bet" }));
    expect(await screen.findByText("Beto Pérez (beto@example.com)")).toBeInTheDocument();
  });

  it("al elegir un resultado lo deja visible en el selector y lo usa como propietario", async () => {
    const ui = userEvent.setup();
    render(dialog());

    await ui.click(screen.getByRole("combobox"));
    await ui.click(await screen.findByText("Beto Pérez (beto@example.com)"));

    await waitFor(() => expect(screen.getByRole("combobox")).toHaveTextContent("Beto Pérez (beto@example.com)"));

    await ui.type(field("Nombre del establecimiento"), "Nuevo Local");
    await ui.type(field("País"), "Argentina");
    await ui.type(field("Estado"), "Buenos Aires");
    await ui.type(field("Ciudad"), "La Plata");
    await ui.type(field("Dirección"), "Calle 7 1234");
    await ui.type(field("Teléfono"), "221 456 7890");
    await ui.type(field("Email"), "nuevo@local.com");
    await ui.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ userOwnerId: "owner-2" });
  });

  it("la lista se abre debajo del selector (arriba tapaba el resto del formulario)", async () => {
    const ui = userEvent.setup();
    render(dialog());

    await ui.click(screen.getByRole("combobox"));
    const search = await screen.findByPlaceholderText("Buscar por nombre o email...");

    expect(search.closest("[data-side]")).toHaveAttribute("data-side", "bottom");
    expect(document.querySelector("button[role=combobox]")).toHaveAttribute("aria-expanded", "true");
  });

  it("si la búsqueda falla lo dice en el selector", async () => {
    users.getUsersPageService.mockRejectedValue(new Error("Request failed"));
    const ui = userEvent.setup();
    render(dialog());

    await ui.click(screen.getByRole("combobox"));

    expect(await screen.findByText("No se pudo buscar usuarios.")).toBeInTheDocument();
  });
});

describe("EstablishmentDialog: teléfono", () => {
  // PUT /establishments/{id} exige ^\+?[0-9-]+$ (máx. 15) aunque el POST acepta cualquier texto:
  // un establecimiento creado con espacios no se podía volver a editar (400).
  const submitEdit = async (phone: string) => {
    const ui = userEvent.setup();
    render(dialog({ mode: "edit", establishment: { ...establishment, phone } }));
    await ui.click(screen.getByRole("button", { name: "Actualizar" }));
    return ui;
  };

  it("sanea un teléfono con espacios, paréntesis o puntos antes de mandarlo", async () => {
    await submitEdit("+54 (221) 456.7890");

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].phone).toBe("+542214567890");
  });

  it("un teléfono que ya es válido se manda tal cual", async () => {
    await submitEdit("+54-221-4567890");

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].phone).toBe("+54-221-4567890");
  });

  it("lo que se manda cumple siempre la regla del backend", async () => {
    await submitEdit("(011) 5555 1234");

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const sent: string = onSubmit.mock.calls[0][0].phone;
    expect(sent).toMatch(/^\+?[0-9-]+$/);
    expect(sent.length).toBeLessThanOrEqual(15);
  });

  it.each([
    ["con letras", "221 456 7890 int 5"],
    ["demasiado largo", "+54 221 456 7890 123456"],
  ])("un teléfono %s no se manda y muestra el error en español", async (_label, phone) => {
    await submitEdit(phone);

    expect(await screen.findByText(/Teléfono inválido: usa solo números y guiones/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("también se sanea al crear, para que lo creado se pueda editar después", async () => {
    const ui = userEvent.setup();
    render(dialog({ mode: "create" }));
    await ui.click(screen.getByRole("combobox"));
    await ui.click(await screen.findByText("Ana García (ana@example.com)"));
    await ui.type(field("Nombre del establecimiento"), "Local");
    await ui.type(field("País"), "Argentina");
    await ui.type(field("Estado"), "Buenos Aires");
    await ui.type(field("Ciudad"), "La Plata");
    await ui.type(field("Dirección"), "Calle 7");
    await ui.type(field("Teléfono"), "221 456 7890");
    await ui.type(field("Email"), "local@local.com");

    await ui.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].phone).toBe("2214567890");
  });
});
