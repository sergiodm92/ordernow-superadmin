import { useMemo, useState } from "react";
import { monthKeyOf, monthsBetween } from "../utils/availabilityCalendar";

/** The month on screen of a calendar that goes from `today` to `maxDate`: it opens on the month of `initialDate` (today's by default) and cannot leave that range. */
export function useCalendarMonth(today: string, maxDate: string, initialDate: string = today) {
  const months = useMemo(() => monthsBetween(today, maxDate), [today, maxDate]);
  const [month, setMonth] = useState(() => monthKeyOf(initialDate));
  const index = months.indexOf(month);

  const goToMonth = (delta: number) => {
    const next = months[index + delta];
    if (next) setMonth(next);
  };

  return { month, canGoBack: index > 0, canGoForward: index >= 0 && index < months.length - 1, goToMonth };
}
