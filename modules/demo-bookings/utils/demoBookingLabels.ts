import type { StatusPillTone } from "@/components/common/StatusPill";
import { formatDateTime } from "@/modules/admin/utils/establishmentDetail";
import type { DemoBooking, DemoBookingsStatusFilter, DemoBookingStatus } from "../types/demoBooking";

/** The zone the team works in and the hours are written in: a demo at "14:00" is 14:00 here, wherever the panel is opened. */
export const DEMO_TIME_ZONE = "America/Argentina/Buenos_Aires";

/** The tabs of the list, in the order they are drawn. "Próximas" is the one the screen opens on. */
export const DEMO_STATUS_FILTERS: { value: DemoBookingsStatusFilter; label: string }[] = [
  { value: "SCHEDULED", label: "Próximas" },
  { value: "COMPLETED", label: "Hechas" },
  { value: "CANCELED", label: "Canceladas" },
  { value: "ALL", label: "Todas" },
];

const STATUS_LABELS: Record<DemoBookingStatus, string> = {
  SCHEDULED: "Agendada",
  COMPLETED: "Hecha",
  CANCELED: "Cancelada",
};

const STATUS_TONES: Record<DemoBookingStatus, StatusPillTone> = {
  SCHEDULED: "info",
  COMPLETED: "success",
  CANCELED: "neutral",
};

export const demoStatusLabel = (status: DemoBookingStatus): string => STATUS_LABELS[status] ?? status;

export const demoStatusTone = (status: DemoBookingStatus): StatusPillTone => STATUS_TONES[status] ?? "neutral";

/** "15/12/2026, 10:00": the day and hour of the demo on the clock of Argentina. */
export const formatDemoWhen = (iso: string): string => formatDateTime(iso, DEMO_TIME_ZONE);

/** The weekdays of the availability, Monday first (`weekday` 1 to 7). */
export const WEEKDAYS: { weekday: number; label: string }[] = [
  { weekday: 1, label: "Lunes" },
  { weekday: 2, label: "Martes" },
  { weekday: 3, label: "Miércoles" },
  { weekday: 4, label: "Jueves" },
  { weekday: 5, label: "Viernes" },
  { weekday: 6, label: "Sábado" },
  { weekday: 7, label: "Domingo" },
];

/** "10:00": a whole hour as the clock reads it (24 is the end of the day: "24:00"). */
export const hourLabel = (hour: number): string => `${String(hour).padStart(2, "0")}:00`;

/** The link that opens the mail client with the confirmation started, to the email the visitor typed. */
export const confirmationHref = (booking: Pick<DemoBooking, "email" | "startsAt">): string => {
  const subject = `Tu demo de OrderNow: ${formatDemoWhen(booking.startsAt)} (hora de Argentina)`;
  return `mailto:${encodeURIComponent(booking.email).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}`;
};

/** The link that opens a WhatsApp chat with the phone the visitor left (digits only; null when there are too few to be a number). */
export const whatsappHref = (phone: string | null): string | null => {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
};

/** "3 demos por dar" / "1 demo por dar": what the sidebar badge says to a screen reader. */
export const upcomingDemosWords = (count: number): string => `${count} ${count === 1 ? "demo por dar" : "demos por dar"}`;

/** True when the demo's hour has already started: a scheduled one that nobody marked as done. */
export const isPast = (booking: Pick<DemoBooking, "startsAt">, now: Date = new Date()): boolean => new Date(booking.startsAt).getTime() <= now.getTime();
