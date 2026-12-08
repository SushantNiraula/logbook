"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { AutoInput, AutoText, Check, Loading, Section, useLoad } from "./ui";
import { listEvents, loadSlots, loadWeek, saveSlot, saveWeek } from "@/lib/data";
import { sb } from "@/lib/supabase";
import { addDays, dayName, short, today, weekDays, weekStart } from "@/lib/dates";
import { tracked } from "@/lib/saving";
import { emptySlot, kindColor, PLAN_SLOTS, type CalEvent, type Day, type Outcome, type Slot, type SlotKey, type Week } from "@/lib/types";

const REVIEW = [
  ["capture", "Empty every Capture box (7 days)"],
  ["migrate", "Migrate open tasks: do / date / drop"],
  ["results", "Move key results into their project tracker"],
  ["ideas", "Ideas: decide Later / Promote / Drop"],
  ["backup", "Download a backup (Settings)"],
  ["plan", "Fill next week's plan"],
] as const;

export default function WeekView({ start }: { start: string }) {
  const end = addDays(start, 6);
  const { data, error } = useLoad(
    async () => {
      const [week, slots, days, events] = await Promise.all([
        loadWeek(start),
        loadSlots(start, end),
        sb().from("days").select("*").gte("date", start).lte("date", end),
        listEvents(start, end),
      ]);
      if (days.error) throw new Error(days.error.message);
      return { week, slots, days: (days.data ?? []) as Day[], events };
    },
    [start],
  );
  if (!data) return <Loading error={error} />;
  return <WeekBody key={start} start={start} week={data.week} slots={data.slots} days={data.days} events={data.events} />;
}

function WeekBody({
  start,
  week: w0,
  slots: s0,
  days,
  events,
}: {
  start: string;
  week: Week;
  slots: Slot[];
  days: Day[];
  events: CalEvent[];
}) {
  const [week, setWeek] = useState(w0);
  const weekRef = useRef(w0);
  const [slots, setSlots] = useState(s0);
  const [clip, setClip] = useState<{ area: string; task: string } | null>(null);
  const dates = weekDays(start);
  const thisWeek = weekStart(today()) === start;

  function patchWeek(p: Partial<Week>) {
    weekRef.current = { ...weekRef.current, ...p };
    setWeek(weekRef.current);
    return saveWeek(start, p);
  }

  function patchOutcome(gi: number, f: (o: Outcome) => Outcome) {
    const outcomes = weekRef.current.outcomes.map((o, i) => (i === gi ? f(o) : o));
    return patchWeek({ outcomes });
  }

  function cell(date: string, key: SlotKey): Slot | undefined {
    return slots.find((s) => s.date === date && s.slot === key);
  }

  function patchCell(date: string, key: SlotKey, p: Partial<Slot>) {
    setSlots((all) => {
      const i = all.findIndex((s) => s.date === date && s.slot === key);
      if (i === -1) return [...all, { ...emptySlot(date, key), ...p }];
      const copy = all.slice();
      copy[i] = { ...copy[i], ...p };
      return copy;
    });
    return saveSlot(date, key, p);
  }

  async function paste(date: string, key: SlotKey) {
    if (!clip) return;
    await tracked(patchCell(date, key, { planned_area: clip.area, planned_task: clip.task, planned_by: "me" }));
  }

  async function pasteDay(date: string) {
    if (!clip) return;
    for (const s of PLAN_SLOTS) {
      const c = cell(date, s.key);
      if (!c?.planned_area && !c?.planned_task) await paste(date, s.key);
    }
  }

  // ---- numbers for the review (Measured from your own entries)
  const used = slots.filter((s) => s.slot !== "work" && (s.did.trim() || s.status === "done" || s.status === "partial"));
  const filled = new Set([
    ...days.filter((d) => d.top1 || d.capture || d.notes).map((d) => d.date),
    ...slots.filter((s) => s.did.trim()).map((s) => s.date),
  ]).size;
  const topHit = days.filter((d) => d.top1_done).length;
  const sleeps = days.map((d) => d.sleep_h).filter((x): x is number => x != null);
  const avgSleep = sleeps.length ? (sleeps.reduce((a, b) => a + Number(b), 0) / sleeps.length).toFixed(1) : "–";
  const byArea: Record<string, number> = {};
  for (const s of used) {
    const a = (s.area || s.planned_area || "unlabelled").trim();
    byArea[a] = (byArea[a] ?? 0) + 1;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link className="btn-ghost" href={`/week/${addDays(start, -7)}`} aria-label="Previous week">←</Link>
        <h1 className="h1 flex-1 min-w-0">
          Week {short(start)} – {short(addDays(start, 6))}
          {thisWeek && <span className="text-accent text-base align-middle ml-2">this week</span>}
        </h1>
        {!thisWeek && <Link className="btn-ghost" href="/week">This week</Link>}
        <Link className="btn-ghost" href={`/week/${addDays(start, 7)}`} aria-label="Next week">→</Link>
      </div>

      <Section title="Outcomes this week" hint="finished results, not activities">
        <div className="mb-4 max-w-md">
          <AutoInput label="Main deadline" value={week.deadline} placeholder="e.g. IELTS 23 Dec" onSave={(v) => patchWeek({ deadline: v })} />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {week.outcomes.map((o, gi) => (
            <div key={gi} className="rounded-xl border border-line p-3">
              <AutoInput
                className="!font-bold !text-accent"
                value={o.area}
                placeholder="Area name"
                onSave={(v) => patchOutcome(gi, (x) => ({ ...x, area: v }))}
              />
              <div className="mt-2 space-y-2">
                {o.items.map((it, ii) => (
                  <div key={ii} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="box"
                      checked={it.done}
                      onChange={(e) =>
                        void tracked(
                          patchOutcome(gi, (x) => ({
                            ...x,
                            items: x.items.map((y, j) => (j === ii ? { ...y, done: e.target.checked } : y)),
                          })),
                        )
                      }
                    />
                    <AutoInput
                      value={it.t}
                      placeholder={`Outcome ${ii + 1}`}
                      onSave={(v) =>
                        patchOutcome(gi, (x) => ({ ...x, items: x.items.map((y, j) => (j === ii ? { ...y, t: v } : y)) }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Slot plan" hint="what goes in each slot — it appears on that day's page">
        {clip ? (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-sm">
            <span>
              Copied: <b>{clip.area || "—"}</b>
              {clip.task && <> · {clip.task}</>}. Tap <b>⇣</b> on any cell to paste, or <b>⇣ day</b> to fill that day&apos;s empty slots.
            </span>
            <button className="ml-auto link" onClick={() => setClip(null)}>Done</button>
          </div>
        ) : (
          <p className="mb-3 text-xs text-muted">Tip: ⧉ copies a cell. Cells marked AI were planned by Claude — edit them freely.</p>
        )}
        <div className="overflow-x-auto -mx-1">
          <table className="w-full border-separate border-spacing-1 min-w-[720px]">
            <thead>
              <tr>
                <th className="w-20" />
                {PLAN_SLOTS.map((s) => (
                  <th key={s.key} className="text-left align-bottom px-1">
                    <div className="text-accent font-bold text-sm uppercase">{s.name}</div>
                    <div className="text-muted text-xs font-normal">{s.time}{s.light && " · light"}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dates.map((d) => (
                <tr key={d} className={d === today() ? "bg-accent-soft/60" : ""}>
                  <td className="align-top pt-2 pr-1">
                    <Link href={`/day/${d}`} className="font-bold hover:text-accent">{dayName(d)}</Link>
                    <div className="text-xs text-muted">{short(d)}{dayName(d) === "Sat" && " · off"}</div>
                    {events
                      .filter((e) => e.date === d)
                      .map((e) => (
                        <div key={e.id} className="text-[10px] leading-tight mt-1 rounded px-1 text-white truncate max-w-20" style={{ background: kindColor(e.kind) }} title={e.title}>
                          {e.start_time ? e.start_time.slice(0, 5) + " " : ""}
                          {e.title}
                        </div>
                      ))}
                    {clip && (
                      <button className="text-xs link mt-1" onClick={() => pasteDay(d)} title="Paste into this day's empty slots">⇣ day</button>
                    )}
                  </td>
                  {PLAN_SLOTS.map((s) => {
                    const c = cell(d, s.key);
                    return (
                      <td key={s.key} className="align-top">
                        <div className="rounded-lg border border-line p-1 space-y-1 bg-panel">
                          <div className="flex items-center justify-between px-1 h-5">
                            {c?.planned_by === "ai" ? (
                              <span className="text-[10px] font-bold text-accent" title="Planned by Claude">AI</span>
                            ) : (
                              <span />
                            )}
                            <div className="flex items-center gap-1 text-xs">
                              {clip && (
                                <button className="text-accent font-bold" title="Paste" onClick={() => paste(d, s.key)}>⇣</button>
                              )}
                              {(c?.planned_area || c?.planned_task) && (
                                <button
                                  className="text-muted hover:text-accent"
                                  title="Copy this cell"
                                  onClick={() => setClip({ area: c?.planned_area ?? "", task: c?.planned_task ?? "" })}
                                >
                                  ⧉
                                </button>
                              )}
                            </div>
                          </div>
                          <AutoInput
                            className="!py-1 !px-2 font-semibold"
                            value={c?.planned_area ?? ""}
                            placeholder="Area"
                            onSave={(v) => patchCell(d, s.key, { planned_area: v, planned_by: "me" })}
                          />
                          <AutoText
                            className="!py-1 !px-2 text-sm"
                            rows={1}
                            value={c?.planned_task ?? ""}
                            placeholder="Task · start cue"
                            onSave={(v) => patchCell(d, s.key, { planned_task: v, planned_by: "me" })}
                          />
                          {c?.did?.trim() && <div className="text-xs text-muted px-1 truncate" title={c.did}>✓ {c.did}</div>}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Not this week" hint="things I decided not to do">
        <AutoText value={week.not_this_week} rows={2} onSave={(v) => patchWeek({ not_this_week: v })} />
      </Section>

      <Section title="Saturday review" hint="30 min">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <Stat label="Days logged" value={`${filled} / 7`} />
          <Stat label="Top 1 hit" value={`${topHit} / 7`} />
          <Stat label="Slots used" value={`${used.length} / 24`} />
          <Stat label="Avg sleep" value={`${avgSleep} h`} />
        </div>
        {Object.keys(byArea).length > 0 && (
          <div className="mb-4">
            <span className="lbl">Slots by area</span>
            <div className="flex flex-wrap gap-2">
              {Object.entries(byArea)
                .sort((a, b) => b[1] - a[1])
                .map(([a, n]) => (
                  <span key={a} className="chip">{a}: <b>{n}</b></span>
                ))}
            </div>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-x-6 mb-4">
          {REVIEW.map(([k, label]) => (
            <Check
              key={k}
              checked={!!week.review_checklist?.[k]}
              onChange={(v) => void tracked(patchWeek({ review_checklist: { ...weekRef.current.review_checklist, [k]: v } }))}
            >
              {label}
            </Check>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <AutoText label="What worked" value={week.review_worked} rows={3} onSave={(v) => patchWeek({ review_worked: v })} />
          <AutoText label="What didn't → what I change" value={week.review_changed} rows={3} onSave={(v) => patchWeek({ review_changed: v })} />
        </div>
        <div className="mt-3">
          <AutoText label="Decisions (what, and why)" value={week.review_decisions} rows={3} onSave={(v) => patchWeek({ review_decisions: v })} />
        </div>
      </Section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="text-muted text-sm">{label}</div>
      <div className="text-xl font-bold">{value}</div>
    </div>
  );
}
