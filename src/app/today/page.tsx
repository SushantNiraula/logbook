"use client";

import { useEffect, useState } from "react";
import DayView from "@/components/DayView";
import { today } from "@/lib/dates";

export default function TodayPage() {
  // The date comes from the device clock, so it is read in the browser only.
  const [date, setDate] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDate(today()), 0);
    return () => clearTimeout(t);
  }, []);
  return date ? <DayView date={date} /> : null;
}
