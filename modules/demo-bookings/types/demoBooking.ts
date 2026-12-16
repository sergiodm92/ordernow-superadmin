import type { Schemas } from "@/types/api";

/** A demo somebody booked from the public site. */
export type DemoBooking = Schemas["DemoBookingDto"];

export type DemoBookingStatus = DemoBooking["status"];

/** What the status tabs filter by: one status, or every demo. */
export type DemoBookingsStatusFilter = DemoBookingStatus | "ALL";

/** A stretch of hours inside a day, whole hours in Argentina (`endHour` up to 24). */
export type DemoHours = Schemas["DemoHoursDto"];

/** A stretch of a day the team gives demos in: `date` is `YYYY-MM-DD` in Argentina. */
export type DemoWindow = Schemas["DemoAvailabilityWindowDto"];

/** A demo that holds an hour on the calendar: the demo itself plus the `date` and `startHour` it takes in Argentina. */
export type DemoCalendarBooking = Schemas["DemoCalendarBookingDto"];

/** The days the team opened for demos, with the range a day can still be opened in (`today` to `maxDate`, six months ahead) and the demos that hold an hour from today on. */
export type DemoAvailability = Schemas["DemoAvailabilityDto"];

/** What `PUT /demo-bookings/availability` takes: the hours those days get (only those days change). */
export type DemoAvailabilityUpdate = Schemas["UpdateDemoAvailabilityDto"];

/** A 0-based page of the backend (`content`, and the totals the pager needs). */
export interface DemoBookingsPage {
  content: DemoBooking[];
  totalElements: number;
  totalPages: number;
  size: number;
  /** 0-based index of this page. */
  number: number;
}

export interface DemoBookingsQuery {
  page: number;
  size: number;
  status: DemoBookingsStatusFilter;
  /** Text of the name, email or company; omitted when empty. */
  search?: string;
}
