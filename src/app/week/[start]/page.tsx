"use client";

import { use } from "react";
import WeekView from "@/components/WeekView";
import { isValidDate, weekStart } from "@/lib/dates";

export default function WeekPage({ params }: { params: Promise<{ start: string }> }) {
  const { start } = use(params);
  if (!isValidDate(start)) return <p className="p-8 text-center text-muted">Not a valid date.</p>;
  return <WeekView start={weekStart(start)} />;
}
