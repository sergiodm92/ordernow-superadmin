import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const services = vi.hoisted(() => ({
  getEstablishmentsService: vi.fn(),
  getEstablishmentService: vi.fn(),
  getEstablishmentsOverviewService: vi.fn(),
  createEstablishmentService: vi.fn(),
  updateEstablishmentService: vi.fn(),
  deleteEstablishmentService: vi.fn(),
}));
vi.mock("@/modules/admin/services/establishmentService", () => services);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { useEstablishments } from "@/modules/admin/hooks/useEstablishments";
import { useEstablishmentsList } from "@/modules/admin/hooks/useEstablishmentsList";
import { useEstablishmentsOverview } from "@/modules/admin/hooks/useEstablishmentsOverview";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import type { CreateEstablishmentDto, IEstablishment } from "@/modules/admin/types/establishment";
import { makeOverview } from "../../../helpers/establishments";

const wrapper = ({ children }: { children: ReactNode }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

const saved = { id: 5, name: "Sushi Kaze" } as IEstablishment;

/** The mutations next to the two queries they must refresh (the overview and the picker's list). */
const renderAll = () =>
  renderHook(
    () => ({
      mutations: useEstablishments(),
      overview: useEstablishmentsOverview(),
      list: useEstablishmentsList(),
    }),
    { wrapper }
  );

beforeEach(() => {
  vi.clearAllMocks();
  useEstablishmentsStore.setState({ establishments: [] });
  services.getEstablishmentsOverviewService.mockResolvedValue([makeOverview()]);
  services.getEstablishmentsService.mockResolvedValue([]);
  services.createEstablishmentService.mockResolvedValue(saved);
  services.updateEstablishmentService.mockResolvedValue(saved);
  services.deleteEstablishmentService.mockResolvedValue(undefined);
});

describe("useEstablishmentsOverview", () => {
  it("entrega el resumen que devuelve el servicio", async () => {
    const { result } = renderAll();

    await waitFor(() => expect(result.current.overview.isSuccess).toBe(true));

    expect(result.current.overview.data).toEqual([makeOverview()]);
  });
});

describe("useEstablishments: refresco de las listas", () => {
  it("crear vuelve a pedir el resumen y la lista del selector", async () => {
    const { result } = renderAll();
    await waitFor(() => expect(result.current.overview.isSuccess && result.current.list.isSuccess).toBe(true));

    await act(() => result.current.mutations.createEstablishment({ name: "Sushi Kaze" } as CreateEstablishmentDto));

    expect(services.getEstablishmentsOverviewService).toHaveBeenCalledTimes(2);
    expect(services.getEstablishmentsService).toHaveBeenCalledTimes(2);
  });

  it("editar vuelve a pedir el resumen", async () => {
    const { result } = renderAll();
    await waitFor(() => expect(result.current.overview.isSuccess).toBe(true));

    await act(() => result.current.mutations.updateEstablishment(5, { name: "Sushi Kaze 2" }));

    expect(services.getEstablishmentsOverviewService).toHaveBeenCalledTimes(2);
  });

  it("eliminar vuelve a pedir el resumen", async () => {
    const { result } = renderAll();
    await waitFor(() => expect(result.current.overview.isSuccess).toBe(true));

    await act(() => result.current.mutations.deleteEstablishment(5));

    expect(services.getEstablishmentsOverviewService).toHaveBeenCalledTimes(2);
  });

  it("si el borrado falla no vuelve a pedir nada", async () => {
    services.deleteEstablishmentService.mockRejectedValue(new Error("409"));
    const { result } = renderAll();
    await waitFor(() => expect(result.current.overview.isSuccess).toBe(true));

    let deleted: boolean | undefined;
    await act(async () => {
      deleted = await result.current.mutations.deleteEstablishment(5);
    });

    expect(deleted).toBe(false);
    expect(services.getEstablishmentsOverviewService).toHaveBeenCalledTimes(1);
  });
});
