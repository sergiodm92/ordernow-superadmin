import { useEffect, useState } from "react";
import { dayKey } from "../utils/dates";

const today = (): string => dayKey(new Date().toISOString());

/** The local day as `yyyy-MM-dd`, checked every minute: it changes when midnight passes under an open tab. */
export const useToday = (): string => {
  const [day, setDay] = useState(today);

  useEffect(() => {
    const timer = setInterval(() => setDay(today()), 60_000);
    return () => clearInterval(timer);
  }, []);

  return day;
};
