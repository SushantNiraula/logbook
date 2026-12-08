"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Attachments from "./Attachments";
import LinkedSketches from "./LinkedSketches";
import { AutoInput, AutoText, Check, Chips, Loading, Section, useLoad } from "./ui";
import { createIdea, listEvents, loadDay, loadSlots, saveDay, saveSlot, slotsForDate } from "@/lib/data";
import { bsLabel } from "@/lib/bs";
import { addDays, pretty, today, weekStart } from "@/lib/dates";
import { tracked } from "@/lib/saving";
import { kindColor, SLOTS, type CalEvent, type Day, type ProofLabel, type Slot, type SlotKey, type SlotStatus } from "@/lib/types";

const SHUTDOWN = [
  ["filled", "Every slot filled (or —)"],
  ["capture", "Capture moved out"],
  ["tomorrow", "Tomorrow's Top 1 written"],
  ["done", "Shutdown complete — stop working"],
] as const;

const STATUS: SlotStatus[] = ["open", "done", "partial", "skipped"];
const STATUS_LABEL: Record<SlotStatus, string> = { open: "open", done: "done ✓", partial: "partial", skipped: "skipped" };
const PROOF: ProofLabel[] = ["M", "S", "L", "A"];
const PROOF_LABEL: Record<ProofLabel, string> = { M: "M measured", S: "S simulated", L: "L literature", A: "A assumption" };

export default function DayView({ date }: { date: string }) {
  const { data, error } = useLoad(
    async () => {
      const [day, slots, prev, events] = await Promise.all([
        loadDay(date),
        loadSlots(date, date),
        loadDay(addDays(date, -1)),
        listEvents(date, addDays(date, 60)),
      ]);
      return { day, slots: slotsForDate(slots, date), carry: prev.tomorrow, events };
    },
    [date],
  );
  if (!data) return <Loading error={error} />;
  return <DayBody key={date} date={date} initial={data.day} slots={data.slots} carry={data.carry} events={data.events} />;
}

function DayBody({
  date,
  initial,
  slots: initialSlots,
  carry,
  events,
}: {
  date: string;
  initial: Day;
  slots: Record<SlotKey, Slot>;
  carry: string;
  events: CalEvent[];
}) {
  const router = useRouter();
  const [day, setDay] = useState(initial);
  const [slots, setSlots] = useState(initialSlots);
  const isToday = date === today();
  const logged = SLOTS.filter((d) => slots[d.key].did.trim() || slots[d.key].status === "done").length;

  function patchDay(p: Partial<Day>) {
    setDay((d) => ({ ...d, ...p }));
    return saveDay(date, p);
  }
  function patchSlot(k: SlotKey, p: Partial<Slot>) {
    setSlots((s) => ({ ...s, [k]: { ...s[k], ...p } }));
    return saveSlot(date, k, p);
  }

  async function newIdea() {
    const idea = await tracked(createIdea({ source: `Day ${date}` }));
    if (idea) router.push(`/ideas/${idea.id}`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link className="btn-ghost" href={`/day/${addDays(date, -1)}`} aria-label="Previous day" data-nav="prev">←</Link>
        <h1 className="h1 flex-1 min-w-0">
          {pretty(date)} {isToday && <span className="text-accent text-base align-middle ml-1">today</span>}
          <span className="ml-2 align-middle text-sm font-semibold text-muted" aria-label={`${logged} of ${SLOTS.length} slots logged`}>
            {logged}/{SLOTS.length} logged
          </span>
          <span className="block text-sm font-normal text-muted">{bsLabel(date)} · {bsLabel(date, true)}</span>
        </h1>
        {!isToday && <Link className="btn-ghost" href="/today">Today</Link>}
        <Link className="btn-ghost" href={`/week/${weekStart(date)}`}>Week plan</Link>
        <Link className="btn-ghost" href={`/day/${addDays(date, 1)}`} aria-label="Next day" data-nav="next">→</Link>
      </div>

      <EventsStrip date={date} events={events} />

      <Section title="Top 1 today" hint="the one result that makes today a win">
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            className="box mt-3"
            aria-label="Top 1 done"
            checked={day.top1_done}
            onChange={(e) => void tracked(patchDay({ top1_done: e.target.checked }))}
            title="Done"
          />
          <div className="flex-1">
            <AutoInput value={day.top1} placeholder="Finished result, not an activity" onSave={(v) => patchDay({ top1: v })} />
            {!day.top1 && carry && (
              <button className="text-sm link mt-1" onClick={() => void tracked(patchDay({ top1: carry }))}>
                Use yesterday&apos;s plan: “{carry}”
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-5 mt-4">
          <label className="block w-28">
            <span className="lbl">Sleep (h)</span>
            <input
              className="field"
              type="number"
              step="0.5"
              min="0"
              max="24"
              inputMode="decimal"
              value={day.sleep_h ?? ""}
              onChange={(e) => {
                const v = e.target.value === "" ? null : Number(e.target.value);
                void tracked(patchDay({ sleep_h: v }));
              }}
            />
          </label>
          <div>
            <span className="lbl">Energy</span>
            <Chips
              label="Energy, 1 low to 5 high"
              options={[1, 2, 3, 4, 5] as const}
              value={day.energy as 1 | 2 | 3 | 4 | 5 | null}
              allowNone
              onChange={(v) => void tracked(patchDay({ energy: v }))}
            />
          </div>
        </div>
      </Section>

      {SLOTS.map((def) => (
        <SlotCard
          key={def.key}
          def={def}
          slot={slots[def.key]}
          onPatch={(p) => patchSlot(def.key, p)}
          sources={SLOTS.filter((o) => o.key !== def.key && (slots[o.key].did || slots[o.key].area)).map((o) => ({
            name: o.name,
            slot: slots[o.key],
          }))}
        />
      ))}

      <Section
        title="Capture · today's inbox"
        right={<button className="text-sm link" onClick={newIdea}>+ New idea page</button>}
      >
        <p className="text-sm text-muted mb-2">
          While working in a slot, park anything that is not for this slot here in one line, so you don&apos;t switch tasks.
          At shutdown, move each line: a task → a slot on the Week plan, an idea → Ideas. Then clear the box.
        </p>
        <AutoText value={day.capture} rows={3} placeholder={"email H-BRS about syllabus\nidea: LoRa repeater range test"} onSave={(v) => patchDay({ capture: v })} />
      </Section>

      <Section title="Notes">
        <AutoText value={day.notes} rows={2} placeholder="Free notes for the day (searchable)" onSave={(v) => patchDay({ notes: v })} />
      </Section>

      <Section title="Sketches" hint="drawn in Sketches, linked to this day">
        <LinkedSketches owner={{ day_date: date }} />
      </Section>

      <Section title="Images & files">
        <Attachments owner={{ day_date: date }} />
      </Section>

      <Section title="Shutdown" hint="21:30 · 8 min">
        <div className="grid sm:grid-cols-2 gap-x-6">
          {SHUTDOWN.map(([k, label]) => (
            <Check
              key={k}
              checked={!!day.shutdown?.[k]}
              onChange={(v) => void tracked(patchDay({ shutdown: { ...day.shutdown, [k]: v } }))}
            >
              {label}
            </Check>
          ))}
        </div>
        <div className="mt-3">
          <AutoInput label="Tomorrow's Top 1 →" value={day.tomorrow} placeholder="Shows up on tomorrow's page" onSave={(v) => patchDay({ tomorrow: v })} />
        </div>
      </Section>
    </div>
  );
}

function SlotCard({
  def,
  slot,
  onPatch,
  sources,
}: {
  def: (typeof SLOTS)[number];
  slot: Slot;
  onPatch: (p: Partial<Slot>) => Promise<void>;
  sources: { name: string; slot: Slot }[];
}) {
  const planned = [slot.planned_area, slot.planned_task].filter(Boolean).join(" · ");

  function copyFrom(name: string) {
    const src = sources.find((x) => x.name === name)?.slot;
    if (!src) return;
    if ((slot.did || slot.proof || slot.next) && !confirm(`Replace what is in ${def.name} with ${name}?`)) return;
    void tracked(
      onPatch({
        area: src.area || src.planned_area,
        did: src.did,
        proof: src.proof,
        proof_label: src.proof_label,
        next: src.next,
        status: src.status,
      }),
    );
  }
  return (
    <section className={`card p-4 sm:p-5 ${slot.status === "done" ? "ring-1 ring-accent/30" : ""}`} aria-labelledby={`slot-${def.key}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-3">
        <h2 className="h2" id={`slot-${def.key}`}>{def.name}</h2>
        <span className="text-sm">{def.time}{def.light && " · light"}</span>
        {planned && (
          <span className="text-sm text-muted">
            Plan: {planned}
            {slot.planned_by === "ai" && <b className="text-accent text-[10px] ml-1" title="Planned by Claude">AI</b>}
          </span>
        )}
        {sources.length > 0 && (
          <select
            className="text-xs bg-transparent border border-line rounded-md px-1 py-0.5 text-muted"
            aria-label={`Copy into ${def.name} from another slot`}
            value=""
            onChange={(e) => copyFrom(e.target.value)}
            title="Copy area, did, proof and next from another slot"
          >
            <option value="">⧉ Copy from…</option>
            {sources.map((x) => (
              <option key={x.name} value={x.name}>{x.name}</option>
            ))}
          </select>
        )}
        <div className="ml-auto">
          <Chips label={`${def.name} status`} options={STATUS} labels={STATUS_LABEL} value={slot.status} onChange={(v) => void tracked(onPatch({ status: v ?? "open" }))} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <AutoInput
          label="Area"
          value={slot.area}
          placeholder={slot.planned_area || "e.g. IELTS Writing"}
          onSave={(v) => onPatch({ area: v })}
        />
        <AutoText label="Did" value={slot.did} rows={1} placeholder="Facts: what you finished" onSave={(v) => onPatch({ did: v })} />
      </div>
      <div className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <span className="lbl !mb-0">How / proof</span>
          <Chips label={`${def.name} proof type`} options={PROOF} labels={PROOF_LABEL} value={slot.proof_label} allowNone onChange={(v) => void tracked(onPatch({ proof_label: v }))} />
        </div>
        <AutoText value={slot.proof} rows={1} placeholder="Method, number, file or link" onSave={(v) => onPatch({ proof: v })} />
      </div>
      <div className="mt-3">
        <AutoInput label="Next →" value={slot.next} placeholder="One physical action, verb first" onSave={(v) => onPatch({ next: v })} />
      </div>
    </section>
  );
}

function EventsStrip({ date, events }: { date: string; events: CalEvent[] }) {
  const todays = events.filter((e) => e.date === date);
  const next = events.find((e) => e.date > date && (e.kind === "exam" || e.kind === "deadline"));
  if (!todays.length && !next) return null;
  const days = next ? Math.round((new Date(next.date).getTime() - new Date(date).getTime()) / 864e5) : 0;
  return (
    <div className="card p-3 flex flex-wrap items-center gap-2 text-sm">
      {todays.map((e) => (
        <Link key={e.id} href="/calendar" className="chip text-white" style={{ background: kindColor(e.kind), borderColor: kindColor(e.kind) }}>
          {e.start_time ? e.start_time.slice(0, 5) + " " : ""}
          {e.title}
        </Link>
      ))}
      {next && (
        <Link href="/calendar" className="ml-auto font-semibold" style={{ color: kindColor(next.kind) }}>
          {next.title} in {days} day{days === 1 ? "" : "s"}
        </Link>
      )}
    </div>
  );
}
