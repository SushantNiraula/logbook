"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Chips, Loading, useLoad } from "./ui";
import { createIdea, listIdeas } from "@/lib/data";
import { short } from "@/lib/dates";
import { tracked } from "@/lib/saving";
import type { IdeaStatus } from "@/lib/types";

const FILTERS = ["all", "later", "promote", "drop", "done"] as const;
type Filter = (typeof FILTERS)[number];
export const STATUS_STYLE: Record<IdeaStatus, string> = {
  later: "bg-line/60",
  promote: "bg-accent text-[var(--on-accent)]",
  drop: "line-through opacity-60",
  done: "bg-green-600 text-white",
};

export default function IdeasList() {
  const router = useRouter();
  const { data, error } = useLoad(listIdeas, []);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? []).filter(
      (i) =>
        (filter === "all" || i.status === filter) &&
        (!needle || [i.title, i.area, i.idea, i.problem, i.body].join(" ").toLowerCase().includes(needle)),
    );
  }, [data, filter, q]);

  async function add() {
    const idea = await tracked(createIdea());
    if (idea) router.push(`/ideas/${idea.id}`);
  }

  if (!data) return <Loading error={error} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1 flex-1">Ideas</h1>
        <button className="btn" onClick={add}>+ New idea</button>
      </div>
      <p className="text-sm text-muted">
        Every idea starts as <b>Later</b>. Promote one only at the Saturday review, with a problem, evidence that the current plan fails, and a cost.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Chips options={FILTERS} value={filter} onChange={(v) => setFilter(v ?? "all")} />
        <input className="field max-w-xs" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {shown.length === 0 && <p className="text-muted py-8 text-center">No ideas here yet.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {shown.map((i) => (
          <Link key={i.id} href={`/ideas/${i.id}`} className="card p-4 hover:border-accent block">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted">#{i.no}</span>
              <span className="text-muted">{short(i.created_at.slice(0, 10))}</span>
              {i.area && <span className="chip !py-0">{i.area}</span>}
              <span className={`ml-auto rounded-full px-2 text-xs py-0.5 ${STATUS_STYLE[i.status]}`}>{i.status}</span>
            </div>
            <div className="font-semibold mt-1">{i.title || <span className="text-muted">Untitled</span>}</div>
            {i.idea && <div className="text-sm text-muted line-clamp-2 mt-1">{i.idea}</div>}
          </Link>
        ))}
      </div>
    </div>
  );
}
