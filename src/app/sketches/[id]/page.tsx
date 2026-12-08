"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import SketchCanvas from "@/components/SketchCanvas";
import { AutoInput, Loading, useLoad } from "@/components/ui";
import { deleteSketch, ideaTitles, linkSketch, loadSketch, saveInk, unlinkSketch } from "@/lib/data";
import { addDays, pretty, short, today } from "@/lib/dates";
import { tracked } from "@/lib/saving";
import type { Ink, SketchLink } from "@/lib/types";

export default function SketchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const ok = /^[0-9a-f-]{36}$/i.test(id);
  const { data, error } = useLoad(async () => (ok ? { ink: await loadSketch(id) } : { ink: null }), [id]);
  if (!ok) return <p className="p-8 text-center text-muted">Not a valid sketch link.</p>;
  if (!data) return <Loading error={error} />;
  if (!data.ink) return <Loading error="Sketch not found." />;
  return <Editor key={id} ink={data.ink} />;
}

function Editor({ ink }: { ink: Ink }) {
  const router = useRouter();
  const [links, setLinks] = useState<SketchLink[]>(ink.sketch_links ?? []);
  const [ideas, setIdeas] = useState<{ id: string; no: number; title: string }[]>([]);
  const [date, setDate] = useState("");

  useEffect(() => {
    let live = true;
    ideaTitles().then((r) => live && setIdeas(r), () => {});
    return () => {
      live = false;
    };
  }, []);

  async function refreshLinks() {
    const fresh = await loadSketch(ink.id);
    if (fresh) setLinks(fresh.sketch_links ?? []);
  }

  async function addDay(d: string) {
    if (!d || links.some((l) => l.day_date === d)) return;
    await tracked(linkSketch(ink.id, { day_date: d }));
    await refreshLinks();
  }

  async function addIdea(id: string) {
    if (!id || links.some((l) => l.idea_id === id)) return;
    await tracked(linkSketch(ink.id, { idea_id: id }));
    await refreshLinks();
  }

  async function remove(l: SketchLink) {
    await tracked(unlinkSketch(l.id));
    setLinks((x) => x.filter((y) => y.id !== l.id));
  }

  async function del() {
    if (!confirm("Delete this sketch everywhere it is linked? This cannot be undone.")) return;
    await tracked(deleteSketch(ink.id));
    router.push("/sketches");
  }

  const t = today();
  const ideaName = (id: string) => {
    const i = ideas.find((x) => x.id === id);
    return i ? `#${i.no} ${i.title || "Untitled"}` : "idea";
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/sketches" className="btn-ghost">← Sketches</Link>
        <div className="flex-1 min-w-48">
          <AutoInput
            className="!text-lg !font-semibold"
            value={ink.title}
            placeholder="Sketch title (searchable)"
            onSave={(v) => saveInk(ink.id, { title: v })}
          />
        </div>
        <button className="btn-ghost text-red-600" onClick={del}>Delete</button>
      </div>

      <div className="card p-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="lbl !mb-0 mr-1">Linked to</span>
        {!links.length && <span className="text-muted">nothing yet</span>}
        {links.map((l) => (
          <span key={l.id} className="chip flex items-center gap-1">
            {l.day_date ? (
              <Link href={`/day/${l.day_date}`} className="hover:text-accent">{pretty(l.day_date)}</Link>
            ) : (
              <Link href={`/ideas/${l.idea_id}`} className="hover:text-accent">{ideaName(l.idea_id!)}</Link>
            )}
            <button className="ml-1 text-muted hover:text-red-600" title="Unlink" onClick={() => remove(l)}>✕</button>
          </span>
        ))}
        <span className="mx-1 text-line">|</span>
        <button className="chip" onClick={() => addDay(t)}>+ Today</button>
        <button className="chip" onClick={() => addDay(addDays(t, 1))}>+ Tomorrow ({short(addDays(t, 1))})</button>
        <input type="date" className="field !w-auto !py-1" value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="chip" disabled={!date} onClick={() => addDay(date)}>+ Day</button>
        <select className="field !w-auto !py-1" value="" onChange={(e) => addIdea(e.target.value)}>
          <option value="">+ Idea…</option>
          {ideas.map((i) => (
            <option key={i.id} value={i.id}>#{i.no} {i.title || "Untitled"}</option>
          ))}
        </select>
      </div>

      <SketchCanvas ink={ink} />
      <p className="text-xs text-muted">
        Stylus draws; a finger scrolls; your palm is ignored while the pen is near. Auto-shape straightens big rough lines,
        boxes and circles — small strokes are left alone. Everything saves on its own.
      </p>
    </div>
  );
}
