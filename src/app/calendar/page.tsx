"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AutoInput, AutoText, Loading, useLoad } from "@/components/ui";
import { createEvent, deleteEvent, listEvents, saveEvent } from "@/lib/data";
import { BS_MONTHS, BS_MONTHS_NP, bsLabel, bsMonthLength, fromBS, npDigits, toBS } from "@/lib/bs";
import { addDays, iso, monthName, parse, pretty, today } from "@/lib/dates";
import { tracked } from "@/lib/saving";
import { EVENT_KINDS, kindColor, type CalEvent, type EventKind } from "@/lib/types";

type Mode = "bs" | "ad";
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function loadMode(): Mode {
  try {
    return localStorage.getItem("cal-mode") === "ad" ? "ad" : "bs";
  } catch {
    return "bs";
  }
}

export default function CalendarPage() {
  const [ready, setReady] = useState<{ mode: Mode; t: string } | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setReady({ mode: loadMode(), t: today() }), 0);
    return () => clearTimeout(t);
  }, []);
  return ready ? <Calendar initialMode={ready.mode} t={ready.t} /> : null;
}

function Calendar({ initialMode, t }: { initialMode: Mode; t: string }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const tb = toBS(t);
  const [bsYM, setBsYM] = useState<[number, number]>([tb.y, tb.m]);
  const [adYM, setAdYM] = useState<[number, number]>([parse(t).getFullYear(), parse(t).getMonth()]);
  const [selected, setSelected] = useState(t);
  const [n, setN] = useState(0);

  function switchMode(m: Mode) {
    setMode(m);
    try {
      localStorage.setItem("cal-mode", m);
    } catch {
      /* private mode */
    }
    const b = toBS(selected);
    setBsYM([b.y, b.m]);
    setAdYM([parse(selected).getFullYear(), parse(selected).getMonth()]);
  }

  // the visible month as a list of ISO dates
  const { cells, title, from, to } = useMemo(() => {
    let first: string;
    let len: number;
    let title: string;
    if (mode === "bs") {
      const [y, m] = bsYM;
      first = fromBS(y, m, 1);
      len = bsMonthLength(y, m);
      const lastAd = addDays(first, len - 1);
      title = `${BS_MONTHS[m - 1]} ${y} · ${BS_MONTHS_NP[m - 1]} ${npDigits(y)}  —  ${shortAd(first)} – ${shortAd(lastAd)}`;
    } else {
      const [y, m] = adYM;
      first = iso(new Date(y, m, 1));
      len = new Date(y, m + 1, 0).getDate();
      const lastAd = addDays(first, len - 1);
      const a = toBS(first);
      const b = toBS(lastAd);
      title = `${monthName(y, m)}  —  ${BS_MONTHS[a.m - 1]}${a.m !== b.m ? `–${BS_MONTHS[b.m - 1]}` : ""} ${b.y}`;
    }
    const lead = parse(first).getDay();
    const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: len }, (_, i) => addDays(first, i))];
    return { cells, title, from: first, to: addDays(first, len - 1) };
  }, [mode, bsYM, adYM]);

  const upTo = addDays(t, 120);
  const { data, error } = useLoad(
    async () => {
      const lo = from < t ? from : t;
      const hi = to > upTo ? to : upTo;
      return listEvents(lo, hi);
    },
    [from, to, n],
  );

  function move(delta: number) {
    if (mode === "bs") {
      const [y, m] = bsYM;
      const mm = m + delta;
      setBsYM(mm < 1 ? [y - 1, 12] : mm > 12 ? [y + 1, 1] : [y, mm]);
    } else {
      const d = new Date(adYM[0], adYM[1] + delta, 1);
      setAdYM([d.getFullYear(), d.getMonth()]);
    }
  }

  function goToday() {
    setSelected(t);
    setBsYM([tb.y, tb.m]);
    setAdYM([parse(t).getFullYear(), parse(t).getMonth()]);
  }

  const events = data ?? [];
  const byDate = (d: string) => events.filter((e) => e.date === d);
  const upcoming = events.filter((e) => e.date >= t && e.date <= upTo);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="h1 mr-auto">Calendar</h1>
        <div className="flex rounded-lg border border-line overflow-hidden text-sm">
          <button className={`px-3 py-1.5 ${mode === "bs" ? "bg-accent text-[var(--on-accent)]" : ""}`} onClick={() => switchMode("bs")}>BS (Nepali)</button>
          <button className={`px-3 py-1.5 ${mode === "ad" ? "bg-accent text-[var(--on-accent)]" : ""}`} onClick={() => switchMode("ad")}>AD</button>
        </div>
      </div>
      <p className="text-sm text-muted">
        Today: <b>{pretty(t)}</b> · <b>{bsLabel(t)}</b> · {bsLabel(t, true)}
      </p>

      <div className="card p-3 sm:p-4">
        <div className="flex items-center gap-2 mb-3">
          <button className="btn-ghost" onClick={() => move(-1)} aria-label="Previous month" data-nav="prev">←</button>
          <div className="flex-1 text-center font-semibold">{title}</div>
          <button className="btn-ghost" onClick={goToday}>Today</button>
          <button className="btn-ghost" onClick={() => move(1)} aria-label="Next month" data-nav="next">→</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted mb-1">
          {DOW.map((d) => (
            <div key={d} className={d === "Sat" ? "text-accent font-semibold" : ""}>{d}</div>
          ))}
        </div>
        {!data && error && <Loading error={error} />}
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d, i) => {
            if (!d) return <div key={i} />;
            const b = toBS(d);
            const ad = parse(d).getDate();
            const evs = byDate(d);
            const sat = parse(d).getDay() === 6;
            return (
              <button
                key={d}
                onClick={() => setSelected(d)}
                className={`text-left rounded-lg border p-1 min-h-[72px] sm:min-h-[84px] flex flex-col hover:border-accent ${
                  d === selected ? "border-accent ring-1 ring-accent" : "border-line"
                } ${d === t ? "bg-accent-soft" : "bg-panel"}`}
              >
                <div className="flex items-baseline justify-between">
                  <span className={`font-bold ${sat ? "text-accent" : ""}`}>{mode === "bs" ? npDigits(b.d) : ad}</span>
                  <span className="text-[10px] text-muted">{mode === "bs" ? ad : `${npDigits(b.d)}`}</span>
                </div>
                <div className="mt-0.5 space-y-0.5 overflow-hidden">
                  {evs.slice(0, 3).map((e) => (
                    <div
                      key={e.id}
                      className="text-[10px] leading-tight truncate rounded px-1 text-white"
                      style={{ background: kindColor(e.kind) }}
                      title={e.title}
                    >
                      {e.start_time ? e.start_time.slice(0, 5) + " " : ""}
                      {e.title || "(untitled)"}
                    </div>
                  ))}
                  {evs.length > 3 && <div className="text-[10px] text-muted">+{evs.length - 3} more</div>}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_20rem]">
        <DayPanel key={selected} date={selected} events={byDate(selected)} onChange={() => setN((x) => x + 1)} />
        <section className="card p-4">
          <h2 className="h2 mb-3">Coming up</h2>
          {!upcoming.length && <p className="text-sm text-muted">Nothing in the next 4 months.</p>}
          <ul className="space-y-2">
            {upcoming.map((e) => {
              const days = Math.round((parse(e.date).getTime() - parse(t).getTime()) / 864e5);
              return (
                <li key={e.id}>
                  <button className="text-left w-full" onClick={() => setSelected(e.date)}>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: kindColor(e.kind) }} />
                      <span className="font-medium truncate flex-1">{e.title}</span>
                      <span className={`text-xs font-bold ${days <= 7 ? "text-accent" : "text-muted"}`}>
                        {days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} d`}
                      </span>
                    </div>
                    <div className="text-xs text-muted pl-4">
                      {shortAd(e.date)} · {bsLabel(e.date)}
                      {e.start_time && ` · ${e.start_time.slice(0, 5)}`}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

function shortAd(d: string): string {
  const x = parse(d);
  return `${x.getDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][x.getMonth()]}`;
}

function DayPanel({ date, events, onChange }: { date: string; events: CalEvent[]; onChange: () => void }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<EventKind>("meeting");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [loc, setLoc] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await tracked(
      createEvent({ date, title: title.trim(), kind, start_time: start || null, end_time: end || null, location: loc.trim() }),
    );
    setTitle("");
    setStart("");
    setEnd("");
    setLoc("");
    onChange();
  }

  return (
    <section className="card p-4 space-y-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="h2">{pretty(date)}</h2>
        <span className="text-sm text-muted">{bsLabel(date)} · {bsLabel(date, true)}</span>
        <Link href={`/day/${date}`} className="ml-auto text-sm link">Open day log →</Link>
      </div>

      {events.map((e) => (
        <EventRow key={e.id} e={e} onChange={onChange} />
      ))}

      <form onSubmit={add} className="rounded-xl border border-dashed border-line p-3 space-y-2">
        <div className="text-sm font-semibold">Add an event on this day</div>
        <input className="field" placeholder="e.g. IELTS exam, meeting with supervisor, dentist" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="flex flex-wrap gap-1.5">
          {EVENT_KINDS.map((k) => (
            <button
              type="button"
              key={k.k}
              className="chip"
              style={kind === k.k ? { background: k.color, borderColor: k.color, color: "#fff" } : undefined}
              onClick={() => setKind(k.k)}
            >
              {k.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 items-end">
          <label className="block">
            <span className="lbl">Start</span>
            <input type="time" className="field !w-32" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="block">
            <span className="lbl">End</span>
            <input type="time" className="field !w-32" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <label className="block flex-1 min-w-40">
            <span className="lbl">Where</span>
            <input className="field" value={loc} onChange={(e) => setLoc(e.target.value)} />
          </label>
          <button className="btn" disabled={!title.trim()}>Add</button>
        </div>
      </form>
    </section>
  );
}

function EventRow({ e, onChange }: { e: CalEvent; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  async function del() {
    if (!confirm(`Delete “${e.title}”?`)) return;
    await tracked(deleteEvent(e.id));
    onChange();
  }
  return (
    <div className="rounded-xl border border-line p-3" style={{ borderLeft: `4px solid ${kindColor(e.kind)}` }}>
      <button className="w-full text-left flex items-center gap-2" onClick={() => setOpen((x) => !x)}>
        <span className="font-semibold flex-1">{e.title || "(untitled)"}</span>
        {e.created_by === "ai" && <b className="text-[10px] text-accent">AI</b>}
        <span className="text-sm text-muted">
          {e.start_time ? e.start_time.slice(0, 5) : "all day"}
          {e.end_time ? `–${e.end_time.slice(0, 5)}` : ""}
        </span>
      </button>
      {e.location && !open && <div className="text-sm text-muted">{e.location}</div>}
      {open && (
        <div className="mt-2 space-y-2">
          <AutoInput label="Title" value={e.title} onSave={(v) => saveEvent(e.id, { title: v }).then(onChange)} />
          <div className="flex flex-wrap gap-1.5">
            {EVENT_KINDS.map((k) => (
              <button
                key={k.k}
                className="chip"
                style={e.kind === k.k ? { background: k.color, borderColor: k.color, color: "#fff" } : undefined}
                onClick={() => void tracked(saveEvent(e.id, { kind: k.k }).then(onChange))}
              >
                {k.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="block">
              <span className="lbl">Date</span>
              <input type="date" className="field !w-40" defaultValue={e.date}
                onChange={(x) => x.target.value && void tracked(saveEvent(e.id, { date: x.target.value }).then(onChange))} />
            </label>
            <label className="block">
              <span className="lbl">Start</span>
              <input type="time" className="field !w-32" defaultValue={e.start_time?.slice(0, 5) ?? ""}
                onBlur={(x) => void tracked(saveEvent(e.id, { start_time: x.target.value || null }).then(onChange))} />
            </label>
            <label className="block">
              <span className="lbl">End</span>
              <input type="time" className="field !w-32" defaultValue={e.end_time?.slice(0, 5) ?? ""}
                onBlur={(x) => void tracked(saveEvent(e.id, { end_time: x.target.value || null }).then(onChange))} />
            </label>
          </div>
          <AutoInput label="Where" value={e.location} onSave={(v) => saveEvent(e.id, { location: v })} />
          <AutoText label="Notes" value={e.notes} rows={2} onSave={(v) => saveEvent(e.id, { notes: v })} />
          <button className="btn-ghost text-red-600" onClick={del}>Delete event</button>
        </div>
      )}
    </div>
  );
}
