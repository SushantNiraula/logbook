"use client";

import Link from "next/link";
import { useState } from "react";
import { search, type Hit } from "@/lib/data";
import { pretty } from "@/lib/dates";

const KIND: Record<Hit["kind"], string> = { idea: "Idea", slot: "Slot", day: "Day", file: "File", sketch: "Sketch", event: "Event" };

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    setErr("");
    try {
      setHits(await search(q.trim()));
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    } finally {
      setBusy(false);
    }
  }

  function href(h: Hit): string {
    if (h.kind === "idea") return `/ideas/${h.id}`;
    if (h.kind === "sketch") return `/sketches/${h.id}`;
    return `/day/${h.ref_date}`;
  }

  return (
    <div className="space-y-4">
      <h1 className="h1">Search</h1>
      <form onSubmit={run} className="flex gap-2">
        <input className="field" autoFocus placeholder='e.g. LoRa, "task 2", MQ-4' value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" disabled={busy}>Search</button>
      </form>
      <p className="text-sm text-muted">Searches typed text: slots, days, ideas, sketch titles, text boxes inside sketches, and file captions. Handwriting itself is not searchable.</p>
      {err && <p className="text-red-600">{err}</p>}
      {hits && hits.length === 0 && <p className="text-muted">Nothing found.</p>}
      <div className="space-y-2">
        {hits?.map((h) => (
          <Link key={`${h.kind}-${h.id}`} href={href(h)} className="card p-3 block hover:border-accent">
            <div className="flex items-center gap-2 text-sm text-muted">
              <span className="chip !py-0">{KIND[h.kind]}</span>
              <span>{pretty(h.ref_date)}</span>
            </div>
            <div className="font-semibold mt-1">{h.title}</div>
            {h.snippet && <div className="text-sm text-muted line-clamp-2">{h.snippet}</div>}
          </Link>
        ))}
      </div>
    </div>
  );
}
