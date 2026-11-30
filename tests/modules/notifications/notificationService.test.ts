import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@/config/api.axios", () => ({ default: api }));

import {
  createNotification,
  getNotifications,
  getUnreadCount,
  markAllAsRead,
  markAsRead,
} from "@/modules/notifications/services/notificationService";

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: { data: null } });
  api.put.mockResolvedValue({});
  api.post.mockResolvedValue({});
});

describe("notificationService: URLs y parámetros", () => {
  it("GET /notifications pide la página 0-based tal cual la cuenta el pager del panel", async () => {
    const page = { content: [], totalElements: 0 };
    api.get.mockResolvedValue({ data: { data: page } });

    await expect(getNotifications(0, 10)).resolves.toBe(page);

    expect(api.get).toHaveBeenCalledWith("/notifications", { params: { page: 0, size: 10 }, skipErrorToast: true });
  });

  it("GET /notifications/unread-count devuelve el número", async () => {
    api.get.mockResolvedValue({ data: { data: 4 } });

    await expect(getUnreadCount()).resolves.toBe(4);

    expect(api.get).toHaveBeenCalledWith("/notifications/unread-count", { skipErrorToast: true });
  });

  it("PUT /notifications/{id}/read", async () => {
    await markAsRead("n-1");

    expect(api.put).toHaveBeenCalledWith("/notifications/n-1/read", null, { skipErrorToast: true });
  });

  it("PUT /notifications/read-all", async () => {
    await markAllAsRead();

    expect(api.put).toHaveBeenCalledWith("/notifications/read-all", null, { skipErrorToast: true });
  });

  it("POST /notifications manda el cuerpo tal cual (quien llama explica el 403 y el 404)", async () => {
    const payload = { title: "Aviso", message: "Mantenimiento", audience: "ALL" };

    await createNotification(payload as never);

    expect(api.post).toHaveBeenCalledWith("/notifications", payload, { skipErrorToast: true });
  });
});
