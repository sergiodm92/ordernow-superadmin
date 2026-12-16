import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getApiErrorStatus } from "@/modules/admin/utils/apiError";
import {
  deleteDemoBookingService,
  getDemoAvailabilityService,
  getDemoBookingsPageService,
  getUpcomingDemoBookingsCountService,
  setDemoAvailabilityService,
  updateDemoBookingStatusService,
} from "../services/demoBookingsService";
import type { DemoAvailabilityUpdate, DemoBookingsQuery, DemoBookingStatus } from "../types/demoBooking";

/** Prefix of every query of the demos: a change of status moves a demo between tabs and changes the badge, so it refreshes all. */
export const DEMO_BOOKINGS_QUERY_KEY = "admin-demo-bookings";

/** How often the sidebar asks how many demos are coming. It also asks when the window gets the focus back. */
export const UPCOMING_DEMOS_POLL_MS = 60_000;

/** One page of the demos (0-based). The previous page stays on screen while the next loads. */
export const useDemoBookingsPage = (query: DemoBookingsQuery) =>
  useQuery({
    queryKey: [DEMO_BOOKINGS_QUERY_KEY, "page", query],
    queryFn: () => getDemoBookingsPageService(query),
    placeholderData: keepPreviousData,
  });

/** A failure asking again will not fix: a backend without the route (404) or a session it refuses (401, 403). */
const isLastingFailure = (error: unknown): boolean => {
  const status = getApiErrorStatus(error);
  return status === 401 || status === 403 || status === 404;
};

/**
 * How many demos are still to give (the sidebar badge and the "Próximas (N)" tab). Every minute and on window focus, never in a
 * hidden tab, and it stops for good on a failure asking again will not fix.
 */
export const useUpcomingDemoBookingsCount = () =>
  useQuery({
    queryKey: [DEMO_BOOKINGS_QUERY_KEY, "upcoming-count"],
    queryFn: getUpcomingDemoBookingsCountService,
    refetchInterval: (query) => (isLastingFailure(query.state.error) ? false : UPCOMING_DEMOS_POLL_MS),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: (query) => !isLastingFailure(query.state.error),
  });

/** Refreshes every list and the counter, on success AND on failure: a 404 means another admin already deleted it. */
const useRefreshDemos = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [DEMO_BOOKINGS_QUERY_KEY] });
};

export const useUpdateDemoBookingStatus = () => {
  const refresh = useRefreshDemos();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: DemoBookingStatus }) => updateDemoBookingStatusService(id, status),
    onSettled: refresh,
  });
};

export const useDeleteDemoBooking = () => {
  const refresh = useRefreshDemos();
  return useMutation({ mutationFn: (id: number) => deleteDemoBookingService(id), onSettled: refresh });
};

/** How often the calendar asks again: a visitor can book while the team has it open. Never in a hidden tab. */
export const AVAILABILITY_POLL_MS = 60_000;

/**
 * The days and hours the team gives demos in, the range a day can be opened in and the demos that hold an hour (the calendar and the
 * editor of the hours both read them). It asks again every minute and when the window gets the focus back, so a demo that was just
 * booked shows up; it stops for good on a failure asking again will not fix.
 */
export const useDemoAvailability = () =>
  useQuery({
    queryKey: [DEMO_BOOKINGS_QUERY_KEY, "availability"],
    queryFn: getDemoAvailabilityService,
    refetchInterval: (query) => (isLastingFailure(query.state.error) ? false : AVAILABILITY_POLL_MS),
    refetchIntervalInBackground: false,
  });

export const useSetDemoAvailability = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (update: DemoAvailabilityUpdate) => setDemoAvailabilityService(update),
    onSuccess: (availability) => queryClient.setQueryData([DEMO_BOOKINGS_QUERY_KEY, "availability"], availability),
  });
};
