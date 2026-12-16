import type { DemoAvailability, DemoBooking, DemoBookingsPage, DemoCalendarBooking } from "@/modules/demo-bookings/types/demoBooking";

/** GET /demo-bookings: a SCHEDULED demo Ana booked on the public site (Tuesday 15/12/2026, 10:00 in Argentina). */
export const makeDemoBooking = (overrides: Partial<DemoBooking> = {}): DemoBooking => ({
  id: 17,
  name: "Ana Gómez",
  email: "ana@example.com",
  phone: "+54 11 5555-1234",
  company: "La Bambina",
  notes: "Tengo dos locales y quiero ver el delivery.",
  startsAt: "2026-12-15T13:00:00.000Z",
  endsAt: "2026-12-15T14:00:00.000Z",
  status: "SCHEDULED",
  ipAddress: "190.123.45.67",
  createdAt: "2026-12-12T18:30:00.000Z",
  statusChangedAt: null,
  ...overrides,
});

/** A demo as the calendar reads it: the demo plus the day and hour it takes in Argentina (Tuesday 15/12/2026, 10:00 by default). */
export const makeCalendarBooking = (overrides: Partial<DemoCalendarBooking> = {}): DemoCalendarBooking => ({
  ...makeDemoBooking(),
  date: "2026-12-15",
  startHour: 10,
  ...overrides,
});

export const makeDemoBookingsPage = (content: DemoBooking[], overrides: Partial<DemoBookingsPage> = {}): DemoBookingsPage => ({
  content,
  totalElements: content.length,
  totalPages: content.length === 0 ? 0 : 1,
  size: 20,
  number: 0,
  ...overrides,
});

/** GET /demo-bookings/availability on Tuesday 15/12/2026: days can be opened from today up to six months ahead. */
export const makeDemoAvailability = (windows: DemoAvailability["windows"] = [], overrides: Partial<DemoAvailability> = {}): DemoAvailability => ({
  timeZone: "America/Argentina/Buenos_Aires",
  durationMinutes: 60,
  today: "2026-12-15",
  maxDate: "2027-06-15",
  maxWindowsPerDay: 4,
  windows,
  bookings: [],
  ...overrides,
});
