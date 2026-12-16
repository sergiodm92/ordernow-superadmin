import type { Schemas } from "@/types/api";

/** A demo somebody booked from the public site. */
export type DemoBooking = Schemas["DemoBookingDto"];

export type DemoBookingStatus = DemoBooking["status"];

/** What the status tabs filter by: one status, or every demo. */
export type DemoBookingsStatusFilter = DemoBookingStatus | "ALL";

/** A stretch of a weekday the team gives demos in: `weekday` 1 (Monday) to 7 (Sunday), whole hours in Argentina. */
export type DemoWindow = Schemas["DemoAvailabilityWindowDto"];

/** The weekly hours the team gives demos in. */
export type DemoAvailability = Schemas["DemoAvailabilityDto"];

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
