import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const establishmentService = vi.hoisted(() => ({
  getEstablishmentsService: vi.fn(),
  getEstablishmentService: vi.fn(),
  getEstablishmentsOverviewService: vi.fn(),
  getEstablishmentsOverviewWithMembersService: vi.fn(),
  getEstablishmentPlatformDetailService: vi.fn(),
  createEstablishmentService: vi.fn(),
  updateEstablishmentService: vi.fn(),
  deleteEstablishmentService: vi.fn(),
}));
vi.mock("@/modules/admin/services/establishmentService", () => establishmentService);

const userService = vi.hoisted(() => ({
  updateStaffUserService: vi.fn(),
  updateOwnerRoleService: vi.fn(),
  getUsersPageService: vi.fn(),
  getUserByIdService: vi.fn(),
}));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...userService,
}));

const subscriptionService = vi.hoisted(() => ({ removeAssignedPlanService: vi.fn(), getUsersSubscriptionsService: vi.fn() }));
vi.mock("@/modules/admin/services/subscriptionService", () => subscriptionService);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { useEstablishments } from "@/modules/admin/hooks/useEstablishments";
import {
  ESTABLISHMENT_DETAIL_QUERY_KEY,
  establishmentDetailQueryKey,
  useEstablishmentPlatformDetail,
} from "@/modules/admin/hooks/useEstablishmentPlatformDetail";
import { useRemoveAssignedPlan } from "@/modules/admin/hooks/useUserSubscriptions";
import { invalidateUserQueries, useUpdateOwnerRole, useUpdateStaffRole } from "@/modules/admin/hooks/useUsers";
import { useEstablishmentsStore } from "@/modules/admin/store/establishments";
import type { CreateEstablishmentDto, IEstablishment } from "@/modules/admin/types/establishment";
import { createQueryClient } from "@/providers/queryClient";
import { makeAxiosError } from "../../../helpers/rbac";
import { makePlatformDetail } from "../../../helpers/establishments";

let client: QueryClient;

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

const detailCalls = () => establishmentService.getEstablishmentPlatformDetailService.mock.calls.length;

beforeEach(() => {
  vi.clearAllMocks();
  client = newClient();
  useEstablishmentsStore.setState({ establishments: [] });
  establishmentService.getEstablishmentPlatformDetailService.mockResolvedValue(makePlatformDetail());
  establishmentService.updateEstablishmentService.mockResolvedValue({ id: 12, name: "Nuevo" } as IEstablishment);
  establishmentService.deleteEstablishmentService.mockResolvedValue(undefined);
  establishmentService.createEstablishmentService.mockResolvedValue({ id: 13, name: "Otro" } as IEstablishment);
  userService.updateStaffUserService.mockResolvedValue({});
  userService.updateOwnerRoleService.mockResolvedValue({});
  subscriptionService.removeAssignedPlanService.mockResolvedValue({});
  subscriptionService.getUsersSubscriptionsService.mockResolvedValue([]);
});

describe("la clave de la consulta", () => {
  it("vive bajo el prefijo de los establecimientos, para que sus refrescos la alcancen", () => {
    expect(ESTABLISHMENT_DETAIL_QUERY_KEY).toEqual(["admin-establishments", "detail"]);
    expect(establishmentDetailQueryKey(12)).toEqual(["admin-establishments", "detail", 12]);
  });
});

describe("useEstablishmentPlatformDetail", () => {
  it("pide el detalle del id y lo entrega", async () => {
    const { result } = renderHook(() => useEstablishmentPlatformDetail(12), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(establishmentService.getEstablishmentPlatformDetailService).toHaveBeenCalledTimes(1);
    expect(establishmentService.getEstablishmentPlatformDetailService).toHaveBeenCalledWith(12);
    expect(result.current.data).toEqual(makePlatformDetail());
  });

  it("guarda el resultado en la clave del id", async () => {
    const { result } = renderHook(() => useEstablishmentPlatformDetail(12), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(client.getQueryData(establishmentDetailQueryKey(12))).toEqual(makePlatformDetail());
    expect(client.getQueryData(establishmentDetailQueryKey(13))).toBeUndefined();
  });

  it("con un id nulo (la URL no tenía uno válido) no hace ninguna petición", async () => {
    const { result } = renderHook(() => useEstablishmentPlatformDetail(null), { wrapper });

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(detailCalls()).toBe(0);
    expect(result.current.fetchStatus).toBe("idle");
    expect(result.current.isPending).toBe(true);
  });

  it("con enabled en falso (se está eliminando) tampoco pide", async () => {
    const { result } = renderHook(() => useEstablishmentPlatformDetail(12, { enabled: false }), { wrapper });

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(detailCalls()).toBe(0);
    expect(result.current.fetchStatus).toBe("idle");
  });

  it("un 404 no se reintenta: la página lo muestra enseguida", async () => {
    client = createQueryClient();
    establishmentService.getEstablishmentPlatformDetailService.mockRejectedValue(makeAxiosError(404, "Establishment not found"));

    const { result } = renderHook(() => useEstablishmentPlatformDetail(999), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(detailCalls()).toBe(1);
  });

  it("un 400 tampoco se reintenta", async () => {
    client = createQueryClient();
    establishmentService.getEstablishmentPlatformDetailService.mockRejectedValue(makeAxiosError(400, "Validation failed"));

    const { result } = renderHook(() => useEstablishmentPlatformDetail(5), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(detailCalls()).toBe(1);
  });
});

describe("lo que refresca una página de detalle abierta", () => {
  /** The detail query open, next to the hooks whose changes must refresh it. */
  const renderOpen = () =>
    renderHook(
      () => ({
        detail: useEstablishmentPlatformDetail(12),
        establishments: useEstablishments(),
        staffRole: useUpdateStaffRole(),
        ownerRole: useUpdateOwnerRole(),
        removePlan: useRemoveAssignedPlan(),
      }),
      { wrapper }
    );

  it("editar el establecimiento vuelve a pedir el detalle", async () => {
    const { result } = renderOpen();
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));
    expect(detailCalls()).toBe(1);

    await act(() => result.current.establishments.updateEstablishment(12, { name: "Nuevo" }));

    await waitFor(() => expect(detailCalls()).toBe(2));
  });

  it("crear un establecimiento vuelve a pedirlo también (todo el prefijo)", async () => {
    const { result } = renderOpen();
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));

    await act(() => result.current.establishments.createEstablishment({ name: "Otro" } as CreateEstablishmentDto));

    await waitFor(() => expect(detailCalls()).toBe(2));
  });

  it("eliminar el establecimiento invalida el detalle", async () => {
    const { result } = renderOpen();
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));

    await act(() => result.current.establishments.deleteEstablishment(12));

    await waitFor(() => expect(detailCalls()).toBe(2));
  });

  it("cambiar el rol de una persona del personal lo refresca", async () => {
    const { result } = renderOpen();
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));

    await act(() => result.current.staffRole.mutateAsync({ id: "m-ana", role: "ROLE_CASHIER" } as never));

    await waitFor(() => expect(detailCalls()).toBe(2));
  });

  it("cambiar el rol del dueño lo refresca", async () => {
    const { result } = renderOpen();
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));

    await act(() => result.current.ownerRole.mutateAsync({ id: "owner-juan", role: "ROLE_MULTI_ADMIN" } as never));

    await waitFor(() => expect(detailCalls()).toBe(2));
  });

  it("quitarle al dueño el plan asignado lo refresca (muestra el plan, sus límites y su uso)", async () => {
    const { result } = renderOpen();
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));

    await act(() => result.current.removePlan.mutateAsync("owner-juan"));

    await waitFor(() => expect(detailCalls()).toBe(2));
  });

  it("el refresco de las cuentas (crear, editar o eliminar un usuario) también lo alcanza", async () => {
    const { result } = renderOpen();
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));

    await act(() => invalidateUserQueries(client));

    await waitFor(() => expect(detailCalls()).toBe(2));
  });

  it("un detalle que no está abierto no se pide por refrescar: solo se marca para la próxima vez", async () => {
    const { result } = renderHook(() => ({ establishments: useEstablishments() }), { wrapper });
    client.setQueryData(establishmentDetailQueryKey(12), makePlatformDetail());

    await act(() => result.current.establishments.updateEstablishment(12, { name: "Nuevo" }));

    expect(detailCalls()).toBe(0);
    expect(client.getQueryState(establishmentDetailQueryKey(12))?.isInvalidated).toBe(true);
  });
});
