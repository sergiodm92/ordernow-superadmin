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
  createEstablishmentService: vi.fn(),
  updateEstablishmentService: vi.fn(),
  deleteEstablishmentService: vi.fn(),
}));
vi.mock("@/modules/admin/services/establishmentService", () => service);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import EstablishmentsPage from "@/app/(dashboard)/dashboard/establishments/page";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import type { IEstablishment } from "@/modules/admin/types/establishment";

const makeEstablishment = (overrides: Partial<IEstablishment> = {}) =>
  ({
    id: 12,
    name: "La Parrilla de Juan",
    country: "Argentina",
    state: "Buenos Aires",
    city: "La Plata",
    address: "Calle 7 1234",
    phone: "+54-221-4567890",
    email: "contacto@laparrilla.com",
    userOwnerId: "3f1c9b2e-8a4d-4c1e-9f2a-6b7d8e9f0a1b",
    ...overrides,
  }) as IEstablishment;

const parrilla = makeEstablishment();
const rincon = makeEstablishment({ id: 13, name: "El Rincón", city: "Tandil" });

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EstablishmentsPage />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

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
  service.getEstablishmentsService.mockResolvedValue([parrilla, rincon]);
  service.deleteEstablishmentService.mockResolvedValue(undefined);
});

describe("EstablishmentsPage: listado", () => {
  it("dibuja el encabezado, la acción de crear y las filas con acciones de ícono con nombre accesible", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Establecimientos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo establecimiento" })).toBeInTheDocument();
    expect(await screen.findByText("La Parrilla de Juan")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar La Parrilla de Juan" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar El Rincón" })).toBeInTheDocument();
  });

  it("sin establecimientos muestra un estado vacío con la acción de crear", async () => {
    service.getEstablishmentsService.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("Todavía no hay establecimientos creados.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Nuevo establecimiento" })).toHaveLength(2);
  });

  it("si la carga falla muestra el error con Reintentar, sin un toast propio (ya lo muestra el interceptor)", async () => {
    service.getEstablishmentsService.mockRejectedValueOnce(new Error("Request failed"));
    const ui = renderPage();

    expect(await screen.findByText("No se pudieron cargar los establecimientos.")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    await ui.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("La Parrilla de Juan")).toBeInTheDocument();
  });

  it("Editar abre el diálogo con los datos de la fila", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla de Juan");

    await ui.click(screen.getByRole("button", { name: "Editar El Rincón" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Editar establecimiento" })).toBeInTheDocument();
    expect(within(dialog).getByPlaceholderText("Nombre del establecimiento")).toHaveValue("El Rincón");
    expect(within(dialog).getByPlaceholderText("Ciudad")).toHaveValue("Tandil");
  });

  it("al guardar una edición no manda userOwnerId (el backend lo rechaza con un 400), ni siquiera en uno sin propietario", async () => {
    service.getEstablishmentsService.mockResolvedValue([makeEstablishment({ userOwnerId: "" })]);
    service.updateEstablishmentService.mockResolvedValue(makeEstablishment({ userOwnerId: "", name: "La Parrilla 2" }));
    const ui = renderPage();
    await screen.findByText("La Parrilla de Juan");

    await ui.click(screen.getByRole("button", { name: "Editar La Parrilla de Juan" }));
    const dialog = await screen.findByRole("dialog");
    await ui.click(within(dialog).getByRole("button", { name: "Actualizar" }));

    await waitFor(() => expect(service.updateEstablishmentService).toHaveBeenCalledTimes(1));
    const [id, payload] = service.updateEstablishmentService.mock.calls[0];
    expect(id).toBe(12);
    expect(payload).not.toHaveProperty("userOwnerId");
  });
});

describe("EstablishmentsPage: eliminar", () => {
  it("pide confirmación en un diálogo y no borra hasta confirmar", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla de Juan");

    await ui.click(screen.getByRole("button", { name: "Eliminar La Parrilla de Juan" }));

    expect(await screen.findByRole("alertdialog")).toHaveTextContent("La Parrilla de Juan");
    expect(service.deleteEstablishmentService).not.toHaveBeenCalled();
  });

  it("al confirmar lo borra, lo saca de la lista, avisa una sola vez y cierra", async () => {
    const ui = renderPage();
    await screen.findByText("La Parrilla de Juan");

    await confirmDelete(ui, "La Parrilla de Juan");

    await waitFor(() => expect(service.deleteEstablishmentService).toHaveBeenCalledWith(12));
    await waitFor(() => expect(screen.queryByText("La Parrilla de Juan")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Establecimiento eliminado");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("si tiene historial (409 ESTABLISHMENT_HAS_HISTORY) explica por qué en español, una sola vez, y no lo quita de la lista", async () => {
    service.deleteEstablishmentService.mockRejectedValue(historyError());
    const ui = renderPage();
    await screen.findByText("La Parrilla de Juan");

    await confirmDelete(ui, "La Parrilla de Juan");

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("No se puede eliminar: el establecimiento tiene pedidos, pagos u otro historial.")
    );
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByText("La Parrilla de Juan")).toBeInTheDocument();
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
    await screen.findByText("La Parrilla de Juan");

    await confirmDelete(ui, "La Parrilla de Juan");

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No tiene permiso para eliminar este establecimiento"));
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});
