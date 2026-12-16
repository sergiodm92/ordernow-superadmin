import api from "@/config/api.axios";
import type { ApiData } from "@/types/api";
import type {
  DemoAvailability,
  DemoAvailabilityUpdate,
  DemoBooking,
  DemoBookingsPage,
  DemoBookingsQuery,
  DemoBookingStatus,
  DemoCalendarBooking,
} from "../types/demoBooking";

export const DEMO_BOOKINGS_PAGE_SIZE = 20;

const BASE = "/demo-bookings";

// A bigint id can reach the wire as a string.
const toBooking = (raw: DemoBooking): DemoBooking => ({ ...raw, id: Number(raw.id) });

/** One page of the demos (0-based): the next one first in "Próximas", newest first in the rest. An empty `search` is not sent. */
export const getDemoBookingsPageService = async (query: DemoBookingsQuery): Promise<DemoBookingsPage> => {
  const { search, ...rest } = query;
  const response = await api.get<{ data: ApiData<"/api/v1/demo-bookings", "get"> }>(BASE, {
    params: { ...rest, ...(search ? { search } : {}) },
  });
  const page = response.data.data;
  return { ...page, content: Array.isArray(page.content) ? page.content.map(toBooking) : [] };
};

/**
 * How many demos are still to give: the badge of the sidebar. Polled, so it never toasts: a backend without the route (404) or a
 * session that ended would stack one toast per tick.
 */
export const getUpcomingDemoBookingsCountService = async (): Promise<number> => {
  const response = await api.get<{ data: ApiData<"/api/v1/demo-bookings/upcoming-count", "get"> }>(`${BASE}/upcoming-count`, {
    skipErrorToast: true,
  });
  return Number(response.data.data.upcoming) || 0;
};

/** Moves a demo to `status` (any to any) and answers it as the backend now has it. Canceling frees its hour and the person. */
export const updateDemoBookingStatusService = async (id: number, status: DemoBookingStatus): Promise<DemoBooking> => {
  const response = await api.patch<{ data: DemoBooking }>(`${BASE}/${id}`, { status });
  return toBooking(response.data.data);
};

/** Deletes a demo for good (spam, a test). It cannot be undone. */
export const deleteDemoBookingService = async (id: number): Promise<void> => {
  await api.delete(`${BASE}/${id}`);
};

const toCalendarBooking = (raw: DemoCalendarBooking): DemoCalendarBooking => ({
  ...toBooking(raw),
  date: String(raw.date).slice(0, 10),
  startHour: Number(raw.startHour),
});

const toAvailability = (raw: DemoAvailability): DemoAvailability => ({
  ...raw,
  maxWindowsPerDay: Number(raw.maxWindowsPerDay) || 4,
  windows: Array.isArray(raw.windows)
    ? raw.windows.map((window) => ({ date: String(window.date).slice(0, 10), startHour: Number(window.startHour), endHour: Number(window.endHour) }))
    : [],
  // A backend before the calendar does not send them: the demos are then just not drawn
  bookings: Array.isArray(raw.bookings) ? raw.bookings.map(toCalendarBooking) : [],
});

/**
 * The days the team opened (none at first: nothing can be booked until they are marked), the range a day can be opened in and the demos
 * that hold an hour from today on (the calendar draws them and the editor of the hours marks them).
 */
export const getDemoAvailabilityService = async (): Promise<DemoAvailability> => {
  const response = await api.get<{ data: DemoAvailability }>(`${BASE}/availability`);
  return toAvailability(response.data.data);
};

/**
 * Gives the marked days their hours (what those days had is replaced; no windows closes them). ONLY those days change: the rest of the
 * calendar is left as it was. The demos already booked are not touched.
 */
export const setDemoAvailabilityService = async (update: DemoAvailabilityUpdate): Promise<DemoAvailability> => {
  const response = await api.put<{ data: DemoAvailability }>(`${BASE}/availability`, update);
  return toAvailability(response.data.data);
};
