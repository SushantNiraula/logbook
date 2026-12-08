"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loading, useLoad } from "@/components/ui";
import { sb } from "@/lib/supabase";
import { iso, monthName, today } from "@/lib/dates";
import { isPersonalSlot, SLOTS, type Day, type Slot } from "@/lib/types";

export default function HistoryPage() {
  const [ym, setYm] = useState<[number, number] | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      const d = new Date();
      setYm([d.getFullYear(), d.getMonth()]);
    }, 0);
    return () => clearTimeout(t);
  }, []);
  return ym ? <Month y={ym[0]} m={ym[1]} onMove={(dm) => setYm(shift(ym, dm))} /> : null;
}

function shift([y, m]: [number, number], dm: number): [number, number] {
  const d = new Date(y, m + dm, 1);
  return [d.getFullYear(), d.getMonth()];
}

function Month({ y, m, onMove }: { y: number; m: number; onMove: (dm: number) => void }) {
  const first = new Date(y, m, 1);
  const last = new Date(y, m + 1, 0);
  const from = iso(first);
  const to = iso(last);
  const { data, error } = useLoad(async () => {
    const [d, s] = await Promise.all([
      sb().from("days").select("date,top1,top1_done").gte("date", from).lte("date", to),
      sb().from("slots").select("date,slot,did,status,area,planned_area").gte("date", from).lte("date", to),
    ]);
    if (d.error) throw new Error(d.error.message);
    if (s.error) throw new Error(s.error.message);
    return { days: (d.data ?? []) as Pick<Day, "date" | "top1" | "top1_done">[], slots: (s.data ?? []) as Slot[] };
  }, [from]);

  if (!data) return <Loading error={error} />;
  const cells: (string | null)[] = [
    ...Array.from({ length: first.getDay() }, () => null),
    ...Array.from({ length: last.getDate() }, (_, i) => iso(new Date(y, m, i + 1))),
  ];
  const t = today();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button className="btn-ghost" onClick={() => onMove(-1)} aria-label="Previous month" data-nav="prev">←</button>
        <h1 className="h1 flex-1">{monthName(y, m)}</h1>
        <button className="btn-ghost" onClick={() => onMove(1)} aria-label="Next month" data-nav="next">→</button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-muted">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const day = data.days.find((x) => x.date === d);
          const used = data.slots.filter((s) => s.date === d && isPersonalSlot(s.slot) && (s.did?.trim() || s.status === "done")).length;
          return (
            <Link
              key={d}
              href={`/day/${d}`}
              aria-label={`${d}${day?.top1_done ? ", Top 1 done" : ""}, ${used} of ${SLOTS.length} slots logged`}
              className={`card p-1.5 sm:p-2 min-h-20 flex flex-col hover:border-accent ${d === t ? "!border-accent" : ""}`}
            >
              <div className="flex items-center justify-between text-sm">
                <b>{Number(d.slice(8))}</b>
                {day?.top1_done && <span className="text-accent" title="Top 1 done">★</span>}
              </div>
              <div className="flex gap-0.5 mt-1">
                {SLOTS.map((_, k) => (
                  <span key={k} className={`h-1.5 flex-1 rounded ${k < used ? "bg-accent" : "bg-line"}`} />
                ))}
              </div>
              {day?.top1 && <div className="text-[11px] leading-tight text-muted mt-1 line-clamp-2 text-left">{day.top1}</div>}
            </Link>
          );
        })}
      </div>
      <p className="text-sm text-muted">Bars = slots used that day (out of {SLOTS.length}). ★ = Top 1 done.</p>
    </div>
  );
}
