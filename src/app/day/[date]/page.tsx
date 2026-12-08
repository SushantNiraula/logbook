"use client";

import { use } from "react";
import DayView from "@/components/DayView";
import { isValidDate } from "@/lib/dates";

export default function DayPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = use(params);
  if (!isValidDate(date)) return <p className="p-8 text-center text-muted">Not a valid date.</p>;
  return <DayView date={date} />;
}
