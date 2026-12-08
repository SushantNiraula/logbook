"use client";

import { useEffect, useState } from "react";
import WeekView from "@/components/WeekView";
import { today, weekStart } from "@/lib/dates";

export default function ThisWeekPage() {
  const [start, setStart] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setStart(weekStart(today())), 0);
    return () => clearTimeout(t);
  }, []);
  return start ? <WeekView start={start} /> : null;
}
