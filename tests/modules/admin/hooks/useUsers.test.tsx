import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const services = vi.hoisted(() => ({
  users: { getUsersPageService: vi.fn(), updateStaffUserService: vi.fn(), updateOwnerRoleService: vi.fn() },
  establishments: { getEstablishmentsOverviewService: vi.fn(), getEstablishmentsOverviewWithMembersService: vi.fn() },
  subscriptions: { getUsersSubscriptionsService: vi.fn(), removeAssignedPlanService: vi.fn() },
}));
vi.mock("@/modules/admin/services/userService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admin/services/userService")>()),
  ...services.users,
}));
vi.mock("@/modules/admin/services/establishmentService", () => services.establishments);
vi.mock("@/modules/admin/services/subscriptionService", () => services.subscriptions);

import {
  ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY,
  ESTABLISHMENTS_OVERVIEW_QUERY_KEY,
  useEstablishmentsOverview,
  useEstablishmentsOverviewWithMembers,
} from "@/modules/admin/hooks/useEstablishmentsOverview";
import {
  USERS_QUERY_KEY,
  invalidateUserQueries,
  useRefreshUsers,
  useUpdateOwnerRole,
  useUpdateStaffRole,
  useUsersPage,
} from "@/modules/admin/hooks/useUsers";
import { useRemoveAssignedPlan } from "@/modules/admin/hooks/useUserSubscriptions";
import { BILLING_QUERY_KEY } from "@/modules/billing/hooks/useBilling";
import { makeOverview, makeOverviewWithMembers } from "../../../helpers/establishments";
import { makeAdminUser } from "../../../helpers/users";

const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

const withClient = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };

const pageOf = (data = [makeAdminUser()], total = data.length) => ({ data, total, page: 1, size: 10 });

const unassignedKey = [USERS_QUERY_KEY, "page", { page: 0, size: 10, query: "", unassigned: true }];
const flatKey = [USERS_QUERY_KEY, "page", { page: 0, size: 10, query: "" }];

/** A client that already holds the three lists the users page shows, so the test can see which ones a mutation marks stale. */
const clientWithLists = () => {
  const client = makeClient();
  client.setQueryData(ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY, [makeOverviewWithMembers()]);
  client.setQueryData(unassignedKey, pageOf());
  client.setQueryData(flatKey, pageOf());
  client.setQueryData(ESTABLISHMENTS_OVERVIEW_QUERY_KEY, [makeOverview()]);
  return client;
};

const isStale = (client: QueryClient, key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated === true;

beforeEach(() => {
  vi.clearAllMocks();
  services.users.getUsersPageService.mockResolvedValue(pageOf());
  services.establishments.getEstablishmentsOverviewService.mockResolvedValue([makeOverview()]);
  services.establishments.getEstablishmentsOverviewWithMembersService.mockResolvedValue([makeOverviewWithMembers()]);
  services.users.updateStaffUserService.mockResolvedValue({});
  services.users.updateOwnerRoleService.mockResolvedValue({});
  services.subscriptions.removeAssignedPlanService.mockResolvedValue({});
  services.subscriptions.getUsersSubscriptionsService.mockResolvedValue([]);
});

describe("useEstablishmentsOverviewWithMembers", () => {
  it("entrega el overview con los miembros que devuelve el servicio", async () => {
    const { result } = renderHook(() => useEstablishmentsOverviewWithMembers(), { wrapper: withClient(makeClient()) });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual([makeOverviewWithMembers()]);
  });

  it("tiene su propia clave: el overview liso (la página de establecimientos) no baja los miembros", async () => {
    const client = makeClient();
    const { result } = renderHook(() => useEstablishmentsOverview(), { wrapper: withClient(client) });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(services.establishments.getEstablishmentsOverviewService).toHaveBeenCalledTimes(1);
    expect(services.establishments.getEstablishmentsOverviewWithMembersService).not.toHaveBeenCalled();
    expect(ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY).not.toEqual(ESTABLISHMENTS_OVERVIEW_QUERY_KEY);
    expect(client.getQueryData(ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY)).toBeUndefined();
  });

  it("los dos overviews conviven con datos distintos en la misma caché", async () => {
    const client = makeClient();
    const { result } = renderHook(
      () => ({ plain: useEstablishmentsOverview(), members: useEstablishmentsOverviewWithMembers() }),
      { wrapper: withClient(client) }
    );

    await waitFor(() => expect(result.current.plain.isSuccess && result.current.members.isSuccess).toBe(true));

    expect(result.current.plain.data).toEqual([makeOverview()]);
    expect(result.current.members.data).toEqual([makeOverviewWithMembers()]);
  });

  it("no pide nada mientras `enabled` es false", async () => {
    const { result } = renderHook(() => useEstablishmentsOverviewWithMembers(false), { wrapper: withClient(makeClient()) });

    await act(async () => {});

    expect(result.current.fetchStatus).toBe("idle");
    expect(services.establishments.getEstablishmentsOverviewWithMembersService).not.toHaveBeenCalled();
  });
});

describe("useUsersPage", () => {
  it("la lista de siempre no manda `unassigned` y conserva su clave", async () => {
    const client = makeClient();
    const { result } = renderHook(() => useUsersPage({ page: 0, size: 10 }), { wrapper: withClient(client) });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(services.users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 10, query: "" });
    expect(client.getQueryData(flatKey)).toBeDefined();
  });

  it("con unassigned pide solo las cuentas sin establecimiento y las guarda aparte de la lista", async () => {
    const client = makeClient();
    const { result } = renderHook(
      () => ({
        flat: useUsersPage({ page: 0, size: 10 }),
        unassigned: useUsersPage({ page: 0, size: 10, unassigned: true }),
      }),
      { wrapper: withClient(client) }
    );

    await waitFor(() => expect(result.current.flat.isSuccess && result.current.unassigned.isSuccess).toBe(true));

    expect(services.users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 10, query: "", unassigned: true });
    expect(services.users.getUsersPageService).toHaveBeenCalledWith({ page: 0, size: 10, query: "" });
    expect(client.getQueryData(unassignedKey)).toBeDefined();
    expect(client.getQueryData(flatKey)).toBeDefined();
  });

  it("pasa la página de la UI (0) tal cual: la conversión a la base del backend es del servicio", async () => {
    const { result } = renderHook(() => useUsersPage({ page: 2, size: 10, query: "  ana ", unassigned: true }), {
      wrapper: withClient(makeClient()),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(services.users.getUsersPageService).toHaveBeenCalledWith({ page: 2, size: 10, query: "ana", unassigned: true });
  });

  it("no pide nada mientras `enabled` es false", async () => {
    const { result } = renderHook(() => useUsersPage({ page: 0, size: 10, unassigned: true, enabled: false }), {
      wrapper: withClient(makeClient()),
    });

    await act(async () => {});

    expect(result.current.fetchStatus).toBe("idle");
    expect(services.users.getUsersPageService).not.toHaveBeenCalled();
  });
});

describe("refresco de las listas de la página de usuarios", () => {
  it("invalidateUserQueries marca la lista, las cuentas sin establecimiento y el overview con miembros", async () => {
    const client = clientWithLists();

    await invalidateUserQueries(client);

    expect(isStale(client, flatKey)).toBe(true);
    expect(isStale(client, unassignedKey)).toBe(true);
    expect(isStale(client, ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY)).toBe(true);
  });

  it("useRefreshUsers hace lo mismo desde un componente", async () => {
    const client = clientWithLists();
    const { result } = renderHook(() => useRefreshUsers(), { wrapper: withClient(client) });

    await act(() => result.current());

    expect(isStale(client, unassignedKey)).toBe(true);
    expect(isStale(client, ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY)).toBe(true);
  });

  it("cambiar el rol de un empleado refresca también el overview con miembros", async () => {
    const client = clientWithLists();
    const { result } = renderHook(() => useUpdateStaffRole(), { wrapper: withClient(client) });

    await act(() => result.current.mutateAsync({ id: "u-1", role: "ROLE_CASHIER" }));

    expect(services.users.updateStaffUserService).toHaveBeenCalledWith("u-1", { role: "ROLE_CASHIER" });
    expect(isStale(client, flatKey)).toBe(true);
    expect(isStale(client, unassignedKey)).toBe(true);
    expect(isStale(client, ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY)).toBe(true);
  });

  it("y lo refresca aunque el cambio de rol falle (la fila en pantalla puede estar vieja)", async () => {
    services.users.updateStaffUserService.mockRejectedValue(new Error("404"));
    const client = clientWithLists();
    const { result } = renderHook(() => useUpdateStaffRole(), { wrapper: withClient(client) });

    await act(async () => {
      await result.current.mutateAsync({ id: "u-1", role: "ROLE_CASHIER" }).catch(() => {});
    });

    expect(isStale(client, ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY)).toBe(true);
    expect(isStale(client, unassignedKey)).toBe(true);
  });

  it("cambiar el rol de un dueño refresca la lista, las cuentas sin establecimiento, el overview y el overview con miembros", async () => {
    const client = clientWithLists();
    const { result } = renderHook(() => useUpdateOwnerRole(), { wrapper: withClient(client) });

    await act(() => result.current.mutateAsync({ id: "u-1", role: "ROLE_MULTI_ADMIN" }));

    expect(isStale(client, flatKey)).toBe(true);
    expect(isStale(client, unassignedKey)).toBe(true);
    expect(isStale(client, ESTABLISHMENTS_OVERVIEW_QUERY_KEY)).toBe(true);
    expect(isStale(client, ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY)).toBe(true);
  });

  it("quitar el plan asignado refresca el overview con miembros (el plan del dueño sale de ahí)", async () => {
    const client = clientWithLists();
    const { result } = renderHook(() => useRemoveAssignedPlan(), { wrapper: withClient(client) });

    await act(() => result.current.mutateAsync("u-1"));

    expect(services.subscriptions.removeAssignedPlanService).toHaveBeenCalledWith("u-1");
    expect(isStale(client, ESTABLISHMENTS_OVERVIEW_MEMBERS_QUERY_KEY)).toBe(true);
  });

  it("quitar el plan asignado también refresca los cobros: la suscripción de cada establecimiento y la tabla de suscriptores", async () => {
    const client = clientWithLists();
    const billingKeys = [
      [BILLING_QUERY_KEY, "establishment", 12],
      [BILLING_QUERY_KEY, "subscribers"],
    ] as const;
    for (const key of billingKeys) client.setQueryData(key, {});
    const { result } = renderHook(() => useRemoveAssignedPlan(), { wrapper: withClient(client) });

    await act(() => result.current.mutateAsync("u-1"));

    for (const key of billingKeys) expect(isStale(client, key)).toBe(true);
  });

  it("el overview liso de los establecimientos no se toca al refrescar solo los usuarios", async () => {
    const client = clientWithLists();

    await invalidateUserQueries(client);

    expect(isStale(client, ESTABLISHMENTS_OVERVIEW_QUERY_KEY)).toBe(false);
  });
});
