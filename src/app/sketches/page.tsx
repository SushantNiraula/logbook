"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import SketchPreview from "@/components/SketchPreview";
import { Loading, useLoad } from "@/components/ui";
import { createSketch, listSketches } from "@/lib/data";
import { short } from "@/lib/dates";
import { tracked } from "@/lib/saving";

export default function SketchesPage() {
  const router = useRouter();
  const { data, error } = useLoad(listSketches, []);
  const [q, setQ] = useState("");
  const [onlyLoose, setOnlyLoose] = useState(false);

  const shown = useMemo(
    () =>
      (data ?? []).filter(
        (s) =>
          (!onlyLoose || !s.sketch_links?.length) &&
          (!q.trim() || s.title.toLowerCase().includes(q.trim().toLowerCase())),
      ),
    [data, q, onlyLoose],
  );

  async function add() {
    const ink = await tracked(createSketch());
    if (ink) router.push(`/sketches/${ink.id}`);
  }

  if (!data) return <Loading error={error} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1 flex-1">Sketches</h1>
        <button className="btn" onClick={add}>+ New sketch</button>
      </div>
      <p className="text-sm text-muted">
        Sketch on a full canvas, then link it to any days or ideas. Give each sketch a title so search can find it.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input className="field max-w-xs" placeholder="Filter by title…" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="box" checked={onlyLoose} onChange={(e) => setOnlyLoose(e.target.checked)} />
          only sketches not linked anywhere
        </label>
      </div>
      {!shown.length && <p className="text-muted py-8 text-center">No sketches yet.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((s) => (
          <Link key={s.id} href={`/sketches/${s.id}`} className="card overflow-hidden hover:border-accent block">
            <SketchPreview ink={s} maxH={200} />
            <div className="px-3 py-2 border-t border-line">
              <div className="font-medium truncate">{s.title || "Untitled sketch"}</div>
              <div className="text-xs text-muted flex flex-wrap gap-x-2">
                <span>edited {short(s.updated_at.slice(0, 10))}</span>
                {s.sketch_links?.map((l) =>
                  l.day_date ? <span key={l.id}>· day {short(l.day_date)}</span> : <span key={l.id}>· idea</span>,
                )}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
