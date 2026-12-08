"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Attachments from "./Attachments";
import LinkedSketches from "./LinkedSketches";
import { AutoInput, AutoText, Chips, Loading, Section, useLoad } from "./ui";
import { deleteIdea, loadIdea, saveIdea } from "@/lib/data";
import { pretty, today } from "@/lib/dates";
import { tracked } from "@/lib/saving";
import type { Idea, IdeaStatus } from "@/lib/types";

const STATUSES: IdeaStatus[] = ["later", "promote", "drop", "done"];

export default function IdeaEditor({ id }: { id: string }) {
  const { data, error } = useLoad(async () => ({ idea: await loadIdea(id) }), [id]);
  if (!data) return <Loading error={error} />;
  if (!data.idea) return <Loading error="Idea not found." />;
  return <Body key={id} initial={data.idea} />;
}

function Body({ initial }: { initial: Idea }) {
  const router = useRouter();
  const [idea, setIdea] = useState(initial);
  const save = (p: Partial<Idea>) => {
    setIdea((x) => ({ ...x, ...p }));
    return saveIdea(idea.id, p);
  };

  async function remove() {
    if (!confirm(`Delete idea #${idea.no} and all its sketches and files? This cannot be undone.`)) return;
    await tracked(deleteIdea(idea.id));
    router.push("/ideas");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/ideas" className="btn-ghost">← Ideas</Link>
        <span className="text-muted">#{idea.no} · {pretty(idea.created_at.slice(0, 10))}</span>
        <button className="ml-auto btn-ghost text-red-600" onClick={remove}>Delete</button>
      </div>

      <div className="card p-4 sm:p-5 space-y-3">
        <AutoInput className="!text-xl !font-bold" value={idea.title} placeholder="Title" onSave={(v) => save({ title: v })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <AutoInput label="Area" value={idea.area} placeholder="e.g. Hajiri, Lab, Master's" onSave={(v) => save({ area: v })} />
          <AutoInput label="Source / trigger" value={idea.source} placeholder="Where it came from" onSave={(v) => save({ source: v })} />
        </div>
        <div>
          <span className="lbl">Status</span>
          <Chips
            options={STATUSES}
            value={idea.status}
            onChange={(v) => void tracked(save({ status: v ?? "later", decision_date: idea.decision_date ?? (v !== "later" ? today() : null) }))}
          />
        </div>
      </div>

      <Section title="The idea" hint="in one sentence">
        <AutoText value={idea.idea} rows={2} onSave={(v) => save({ idea: v })} />
      </Section>
      <Section title="Problem it solves" hint="for whom, and how bad">
        <AutoText value={idea.problem} rows={2} onSave={(v) => save({ problem: v })} />
      </Section>

      <Section title="Sketches, diagrams & graphs">
        <LinkedSketches owner={{ idea_id: idea.id }} />
      </Section>

      <Section title="Images & files">
        <Attachments owner={{ idea_id: idea.id }} />
      </Section>

      <Section title="Notes" hint="long-form, typed">
        <AutoText value={idea.body} rows={5} placeholder="Details, links, maths…" onSave={(v) => save({ body: v })} />
      </Section>

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="What I know" hint="label M / S / L / A">
          <AutoText value={idea.know} rows={4} onSave={(v) => save({ know: v })} />
        </Section>
        <Section title="What I don't know yet" hint="open questions">
          <AutoText value={idea.unknown} rows={4} onSave={(v) => save({ unknown: v })} />
        </Section>
        <Section title="Smallest test" hint="one measurable result">
          <AutoText value={idea.smallest_test} rows={3} onSave={(v) => save({ smallest_test: v })} />
        </Section>
        <Section title="Cost" hint="time · money · what it displaces">
          <AutoText value={idea.cost} rows={3} onSave={(v) => save({ cost: v })} />
        </Section>
      </div>

      <Section title="Decision" hint="only at the Saturday review">
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <label className="block">
            <span className="lbl">Date</span>
            <input
              type="date"
              className="field"
              value={idea.decision_date ?? ""}
              onChange={(e) => void tracked(save({ decision_date: e.target.value || null }))}
            />
          </label>
          <AutoInput label="Because" value={idea.decision_reason} onSave={(v) => save({ decision_reason: v })} />
        </div>
        <div className="mt-3">
          <AutoInput label="If promoted, first step →" value={idea.first_step} onSave={(v) => save({ first_step: v })} />
        </div>
      </Section>
    </div>
  );
}
