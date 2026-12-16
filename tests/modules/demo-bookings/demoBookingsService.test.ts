import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@/config/api.axios", () => ({ default: api }));

import {
  DEMO_BOOKINGS_PAGE_SIZE,
  deleteDemoBookingService,
  getDemoAvailabilityService,
  getDemoBookingsPageService,
  getUpcomingDemoBookingsCountService,
  setDemoAvailabilityService,
  updateDemoBookingStatusService,
} from "@/modules/demo-bookings/services/demoBookingsService";
import { makeCalendarBooking, makeDemoAvailability, makeDemoBooking, makeDemoBookingsPage } from "../../helpers/demoBookings";

const envelope = (data: unknown) => ({ data: { success: true, message: "ok", data } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getDemoBookingsPageService", () => {
  it("pide la página 0-based con el estado, y no manda la búsqueda vacía", async () => {
    api.get.mockResolvedValue(envelope(makeDemoBookingsPage([makeDemoBooking()])));

    await getDemoBookingsPageService({ page: 2, size: DEMO_BOOKINGS_PAGE_SIZE, status: "COMPLETED" });

    expect(api.get).toHaveBeenCalledWith("/demo-bookings", { params: { page: 2, size: 20, status: "COMPLETED" } });
  });

  it("manda la búsqueda cuando hay texto", async () => {
    api.get.mockResolvedValue(envelope(makeDemoBookingsPage([])));

    await getDemoBookingsPageService({ page: 0, size: 20, status: "ALL", search: "bambina" });

    expect(api.get).toHaveBeenCalledWith("/demo-bookings", { params: { page: 0, size: 20, status: "ALL", search: "bambina" } });
  });

  it("devuelve la página con el id como número (un bigint puede llegar como texto)", async () => {
    api.get.mockResolvedValue(envelope(makeDemoBookingsPage([makeDemoBooking({ id: "17" as unknown as number })], { totalElements: 41, totalPages: 3 })));

    const page = await getDemoBookingsPageService({ page: 0, size: 20, status: "SCHEDULED" });

    expect(page.content[0].id).toBe(17);
    expect(page).toMatchObject({ totalElements: 41, totalPages: 3 });
  });

  it("una respuesta sin lista no rompe: devuelve una página vacía", async () => {
    api.get.mockResolvedValue(envelope({ totalElements: 0, totalPages: 0, size: 20, number: 0 }));

    expect((await getDemoBookingsPageService({ page: 0, size: 20, status: "SCHEDULED" })).content).toEqual([]);
  });
});

describe("getUpcomingDemoBookingsCountService", () => {
  it("lee las que quedan por dar de /demo-bookings/upcoming-count, sin toast (se consulta cada minuto)", async () => {
    api.get.mockResolvedValue(envelope({ upcoming: 3 }));

    await expect(getUpcomingDemoBookingsCountService()).resolves.toBe(3);

    expect(api.get).toHaveBeenCalledWith("/demo-bookings/upcoming-count", { skipErrorToast: true });
  });

  it("un número como texto se lee como número y uno que no es número, como 0", async () => {
    api.get.mockResolvedValueOnce(envelope({ upcoming: "5" }));
    await expect(getUpcomingDemoBookingsCountService()).resolves.toBe(5);

    api.get.mockResolvedValueOnce(envelope({}));
    await expect(getUpcomingDemoBookingsCountService()).resolves.toBe(0);
  });
});

describe("updateDemoBookingStatusService / deleteDemoBookingService", () => {
  it("manda el estado nuevo con PATCH y devuelve la demo como quedó", async () => {
    api.patch.mockResolvedValue(envelope(makeDemoBooking({ status: "CANCELED", statusChangedAt: "2026-12-12T19:00:00.000Z" })));

    const booking = await updateDemoBookingStatusService(17, "CANCELED");

    expect(api.patch).toHaveBeenCalledWith("/demo-bookings/17", { status: "CANCELED" });
    expect(booking).toMatchObject({ id: 17, status: "CANCELED" });
  });

  it("borra con DELETE", async () => {
    api.delete.mockResolvedValue({ data: undefined });

    await deleteDemoBookingService(17);

    expect(api.delete).toHaveBeenCalledWith("/demo-bookings/17");
  });
});

describe("the availability", () => {
  it("lee los días con los números como números", async () => {
    api.get.mockResolvedValue(
      envelope(makeDemoAvailability([{ date: "2026-12-15", startHour: "10" as unknown as number, endHour: 18 }]))
    );

    const availability = await getDemoAvailabilityService();

    expect(api.get).toHaveBeenCalledWith("/demo-bookings/availability");
    expect(availability.windows).toEqual([{ date: "2026-12-15", startHour: 10, endHour: 18 }]);
    expect(availability).toMatchObject({ today: "2026-12-15", maxDate: "2027-06-15", maxWindowsPerDay: 4 });
  });

  it("una respuesta sin franjas no rompe: no hay ninguna", async () => {
    api.get.mockResolvedValue(envelope({ timeZone: "America/Argentina/Buenos_Aires", durationMinutes: 60, today: "2026-12-15", maxDate: "2027-06-15" }));

    const availability = await getDemoAvailabilityService();

    expect(availability.windows).toEqual([]);
    expect(availability.maxWindowsPerDay).toBe(4);
  });

  it("lee las demos que ocupan una hora, con el día y la hora como texto y números", async () => {
    api.get.mockResolvedValue(
      envelope(
        makeDemoAvailability([], {
          bookings: [makeCalendarBooking({ id: "21" as unknown as number, date: "2026-12-24T00:00:00.000Z", startHour: "11" as unknown as number })],
        })
      )
    );

    const availability = await getDemoAvailabilityService();

    expect(availability.bookings).toHaveLength(1);
    expect(availability.bookings[0]).toMatchObject({ id: 21, date: "2026-12-24", startHour: 11, name: "Ana Gómez" });
  });

  it("un backend que todavía no manda las demos no rompe: el calendario queda sin demos", async () => {
    const { bookings: _omitted, ...withoutBookings } = makeDemoAvailability([{ date: "2026-12-15", startHour: 10, endHour: 18 }]);
    api.get.mockResolvedValue(envelope(withoutBookings));

    const availability = await getDemoAvailabilityService();

    expect(availability.bookings).toEqual([]);
    expect(availability.windows).toHaveLength(1);
  });

  it("guarda las franjas de los días marcados con PUT (solo esos días)", async () => {
    const update = { dates: ["2026-12-17", "2026-12-18"], windows: [{ startHour: 9, endHour: 12 }] };
    api.put.mockResolvedValue(
      envelope(makeDemoAvailability(update.dates.map((date) => ({ date, startHour: 9, endHour: 12 }))))
    );

    const saved = await setDemoAvailabilityService(update);

    expect(api.put).toHaveBeenCalledWith("/demo-bookings/availability", update);
    expect(saved.windows).toHaveLength(2);
  });
});
