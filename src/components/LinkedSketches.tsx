"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import SketchPreview from "./SketchPreview";
import { createSketch, linkSketch, listSketches, sketchesFor, unlinkSketch } from "@/lib/data";
import { short } from "@/lib/dates";
import { tracked } from "@/lib/saving";
import type { Ink } from "@/lib/types";

type Owner = { idea_id: string } | { day_date: string };

/** Sketches linked to a day or an idea: previews, new sketch, link an existing one. */
export default function LinkedSketches({ owner }: { owner: Owner }) {
  const router = useRouter();
  const key = "idea_id" in owner ? owner.idea_id : owner.day_date;
  const [list, setList] = useState<Ink[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [all, setAll] = useState<Ink[] | null>(null);
  const [q, setQ] = useState("");
  const [n, setN] = useState(0);

  useEffect(() => {
    let live = true;
    const o: Owner = "idea_id" in owner ? { idea_id: owner.idea_id } : { day_date: owner.day_date };
    sketchesFor(o).then((r) => live && setList(r), () => live && setList([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, n]);

  async function newSketch() {
    const ink = await tracked(createSketch(owner));
    if (ink) router.push(`/sketches/${ink.id}`);
  }

  async function openPicker() {
    setPicking(true);
    setAll(await listSketches());
  }

  async function pick(ink: Ink) {
    await tracked(linkSketch(ink.id, owner));
    setPicking(false);
    setN((x) => x + 1);
  }

  async function unlink(ink: Ink) {
    const link = ink.sketch_links?.find((l) =>
      "idea_id" in owner ? l.idea_id === owner.idea_id : l.day_date === owner.day_date,
    );
    if (!link || !confirm("Unlink this sketch from here? The sketch itself stays in Sketches.")) return;
    await tracked(unlinkSketch(link.id));
    setN((x) => x + 1);
  }

  const linkedIds = new Set((list ?? []).map((s) => s.id));
  const choices = (all ?? []).filter(
    (s) => !linkedIds.has(s.id) && (!q.trim() || s.title.toLowerCase().includes(q.trim().toLowerCase())),
  );

  return (
    <div className="space-y-3">
      {!!list?.length && (
        <div className="grid gap-3 sm:grid-cols-2">
          {list.map((s) => (
            <div key={s.id} className="card overflow-hidden">
              <Link href={`/sketches/${s.id}`} className="block hover:opacity-90">
                <SketchPreview ink={s} maxH={220} />
              </Link>
              <div className="flex items-center gap-2 px-3 py-2 border-t border-line text-sm">
                <Link href={`/sketches/${s.id}`} className="font-medium truncate flex-1 hover:text-accent">
                  {s.title || "Untitled sketch"}
                </Link>
                <span className="text-muted">{short(s.updated_at.slice(0, 10))}</span>
                <button className="tool" title="Unlink from here" onClick={() => unlink(s)}>⛓</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost" onClick={newSketch}>✎ New sketch here</button>
        <button className="btn-ghost" onClick={openPicker}>🔗 Link an existing sketch</button>
      </div>
      {picking && (
        <div className="card p-3 space-y-2">
          <div className="flex gap-2">
            <input className="field" autoFocus placeholder="Filter by title…" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn-ghost" onClick={() => setPicking(false)}>Close</button>
          </div>
          {!all && <p className="text-muted text-sm">Loading…</p>}
          {all && !choices.length && <p className="text-muted text-sm">No other sketches.</p>}
          <div className="grid gap-2 sm:grid-cols-3 max-h-96 overflow-y-auto">
            {choices.map((s) => (
              <button key={s.id} className="card overflow-hidden text-left hover:border-accent" onClick={() => pick(s)}>
                <SketchPreview ink={s} maxH={120} />
                <div className="px-2 py-1 text-sm truncate">{s.title || "Untitled sketch"}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
