import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import type { ReactNode } from "react";

const service = vi.hoisted(() => ({
  getContactMessagesPageService: vi.fn(),
  getNewContactMessagesCountService: vi.fn(),
  updateContactMessageStatusService: vi.fn(),
  deleteContactMessageService: vi.fn(),
}));
vi.mock("@/modules/contact-messages/services/contactMessagesService", () => service);

import {
  CONTACT_MESSAGES_QUERY_KEY,
  NEW_MESSAGES_POLL_MS,
  useContactMessagesPage,
  useDeleteContactMessage,
  useNewContactMessagesCount,
  useUpdateContactMessageStatus,
} from "@/modules/contact-messages/hooks/useContactMessages";
import { makeAxiosError } from "../../helpers/rbac";
import { makeContactMessage, makeContactMessagesPage } from "../../helpers/contactMessages";

const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, invalidate, wrapper };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useContactMessagesPage", () => {
  it("pide la página con la consulta tal cual", async () => {
    service.getContactMessagesPageService.mockResolvedValue(makeContactMessagesPage([makeContactMessage()]));
    const { wrapper } = setup();
    const query = { page: 0, size: 20, status: "NEW" as const };

    const { result } = renderHook(() => useContactMessagesPage(query), { wrapper });

    await waitFor(() => expect(result.current.data?.content).toHaveLength(1));
    expect(service.getContactMessagesPageService).toHaveBeenCalledWith(query);
  });
});

describe("useUpdateContactMessageStatus y useDeleteContactMessage", () => {
  it("al cambiar el estado refrescan la lista y el contador (misma raíz de clave)", async () => {
    service.updateContactMessageStatusService.mockResolvedValue(makeContactMessage({ status: "READ" }));
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useUpdateContactMessageStatus(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: 41, status: "READ" });
    });

    expect(service.updateContactMessageStatusService).toHaveBeenCalledWith(41, "READ");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [CONTACT_MESSAGES_QUERY_KEY] });
  });

  it("también refrescan cuando falla (otro admin pudo haberlo borrado)", async () => {
    service.deleteContactMessageService.mockRejectedValue(makeAxiosError(404, "not found"));
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useDeleteContactMessage(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync(41)).rejects.toBeTruthy();
    });

    expect(service.deleteContactMessageService).toHaveBeenCalledWith(41);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });
});

describe("useNewContactMessagesCount", () => {
  it("vuelve a preguntar cada minuto y al recuperar el foco de la ventana", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      service.getNewContactMessagesCountService.mockResolvedValue(2);
      const { wrapper } = setup();
      const { result } = renderHook(() => useNewContactMessagesCount(), { wrapper });
      await waitFor(() => expect(result.current.data).toBe(2));
      expect(service.getNewContactMessagesCountService).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(NEW_MESSAGES_POLL_MS);
      });
      await waitFor(() => expect(service.getNewContactMessagesCountService).toHaveBeenCalledTimes(2));

      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });
      await waitFor(() => expect(service.getNewContactMessagesCountService).toHaveBeenCalledTimes(3));
    } finally {
      focusManager.setFocused(undefined);
      vi.useRealTimers();
    }
  });

  it.each([401, 403, 404])("un %s no se arregla preguntando otra vez: deja de sondear", async (status) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      service.getNewContactMessagesCountService.mockRejectedValue(makeAxiosError(status, "no"));
      const { wrapper } = setup();
      const { result } = renderHook(() => useNewContactMessagesCount(), { wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.data).toBeUndefined();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(NEW_MESSAGES_POLL_MS * 3);
      });
      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });

      expect(service.getNewContactMessagesCountService).toHaveBeenCalledTimes(1);
    } finally {
      focusManager.setFocused(undefined);
      vi.useRealTimers();
    }
  });

  it("un error pasajero (500) sigue sondeando", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      service.getNewContactMessagesCountService.mockRejectedValueOnce(makeAxiosError(500, "boom")).mockResolvedValue(4);
      const { wrapper } = setup();
      const { result } = renderHook(() => useNewContactMessagesCount(), { wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(NEW_MESSAGES_POLL_MS);
      });

      await waitFor(() => expect(result.current.data).toBe(4));
    } finally {
      vi.useRealTimers();
    }
  });
});
