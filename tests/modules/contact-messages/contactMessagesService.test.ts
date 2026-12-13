import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/config/api.axios", () => ({ default: api }));

import {
  CONTACT_MESSAGES_PAGE_SIZE,
  deleteContactMessageService,
  getContactMessagesPageService,
  getNewContactMessagesCountService,
  updateContactMessageStatusService,
} from "@/modules/contact-messages/services/contactMessagesService";
import { makeContactMessage, makeContactMessagesPage } from "../../helpers/contactMessages";

const envelope = (data: unknown) => ({ data: { success: true, message: "ok", data } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getContactMessagesPageService", () => {
  it("pide la página 0-based con el estado, y no manda la búsqueda vacía", async () => {
    api.get.mockResolvedValue(envelope(makeContactMessagesPage([makeContactMessage()])));

    await getContactMessagesPageService({ page: 2, size: CONTACT_MESSAGES_PAGE_SIZE, status: "READ" });

    expect(api.get).toHaveBeenCalledWith("/contact-messages", { params: { page: 2, size: 20, status: "READ" } });
  });

  it("manda la búsqueda cuando hay texto", async () => {
    api.get.mockResolvedValue(envelope(makeContactMessagesPage([])));

    await getContactMessagesPageService({ page: 0, size: 20, status: "ALL", search: "ana" });

    expect(api.get).toHaveBeenCalledWith("/contact-messages", { params: { page: 0, size: 20, status: "ALL", search: "ana" } });
  });

  it("devuelve la página con el id como número (un bigint puede llegar como texto)", async () => {
    api.get.mockResolvedValue(
      envelope(makeContactMessagesPage([makeContactMessage({ id: "41" as unknown as number })], { totalElements: 41, totalPages: 3 }))
    );

    const page = await getContactMessagesPageService({ page: 0, size: 20, status: "NEW" });

    expect(page.content[0].id).toBe(41);
    expect(page).toMatchObject({ totalElements: 41, totalPages: 3 });
  });

  it("una respuesta sin lista no rompe: devuelve una página vacía", async () => {
    api.get.mockResolvedValue(envelope({ totalElements: 0, totalPages: 0, size: 20, number: 0 }));

    const page = await getContactMessagesPageService({ page: 0, size: 20, status: "NEW" });

    expect(page.content).toEqual([]);
  });
});

describe("getNewContactMessagesCountService", () => {
  it("lee los nuevos de /contact-messages/new-count, sin toast (se consulta cada minuto)", async () => {
    api.get.mockResolvedValue(envelope({ newMessages: 3 }));

    await expect(getNewContactMessagesCountService()).resolves.toBe(3);

    expect(api.get).toHaveBeenCalledWith("/contact-messages/new-count", { skipErrorToast: true });
  });

  it("un número como texto se lee como número y uno que no es número, como 0", async () => {
    api.get.mockResolvedValueOnce(envelope({ newMessages: "5" }));
    await expect(getNewContactMessagesCountService()).resolves.toBe(5);

    api.get.mockResolvedValueOnce(envelope({}));
    await expect(getNewContactMessagesCountService()).resolves.toBe(0);
  });
});

describe("updateContactMessageStatusService", () => {
  it("manda el estado nuevo con PATCH y devuelve el mensaje como quedó", async () => {
    api.patch.mockResolvedValue(envelope(makeContactMessage({ status: "ARCHIVED", statusChangedAt: "2026-12-12T19:00:00.000Z" })));

    const message = await updateContactMessageStatusService(41, "ARCHIVED");

    expect(api.patch).toHaveBeenCalledWith("/contact-messages/41", { status: "ARCHIVED" });
    expect(message).toMatchObject({ id: 41, status: "ARCHIVED" });
  });
});

describe("deleteContactMessageService", () => {
  it("borra con DELETE", async () => {
    api.delete.mockResolvedValue({ data: undefined });

    await deleteContactMessageService(41);

    expect(api.delete).toHaveBeenCalledWith("/contact-messages/41");
  });
});
