"use client";

import { useEffect, useRef, useState } from "react";
import { deleteFile, listFiles, saveFileCaption, signedUrls, uploadFile } from "@/lib/data";
import { tracked } from "@/lib/saving";
import type { FileRow } from "@/lib/types";
import { AutoInput } from "./ui";

type Owner = { idea_id: string } | { day_date: string };

/** Images and PDFs attached to a day or an idea. */
export default function Attachments({ owner }: { owner: Owner }) {
  const key = "idea_id" in owner ? owner.idea_id : owner.day_date;
  const [files, setFiles] = useState<FileRow[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    const o: Owner = "idea_id" in owner ? { idea_id: owner.idea_id } : { day_date: owner.day_date };
    listFiles(o)
      .then(async (f) => {
        if (!live) return;
        setFiles(f);
        const u = await signedUrls(f.map((x) => x.path));
        if (live) setUrls(u);
      })
      .catch((e) => live && setErr(String(e?.message ?? e)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setErr("");
    for (const f of Array.from(list)) {
      if (f.size > 10 * 1024 * 1024) {
        setErr(`${f.name} is over 10 MB.`);
        continue;
      }
      setBusy(`Uploading ${f.name}…`);
      try {
        const row = await uploadFile(owner, f);
        const u = await signedUrls([row.path]);
        setFiles((x) => [...(x ?? []), row]);
        setUrls((x) => ({ ...x, ...u }));
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e));
      }
    }
    setBusy("");
    if (input.current) input.current.value = "";
  }

  async function removeFile(f: FileRow) {
    if (!confirm(`Delete ${f.name}?`)) return;
    await tracked(deleteFile(f));
    setFiles((x) => (x ?? []).filter((y) => y.id !== f.id));
  }

  return (
    <div className="space-y-3">
      {!!files?.length && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {files.map((f) => (
            <figure key={f.id} className="card overflow-hidden">
              {f.mime.startsWith("image/") && urls[f.path] ? (
                <a href={urls[f.path]} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urls[f.path]} alt={f.caption || f.name} className="w-full max-h-[480px] object-contain bg-paper" />
                </a>
              ) : (
                <a href={urls[f.path]} target="_blank" rel="noreferrer" className="block p-6 text-center link">
                  📄 {f.name}
                </a>
              )}
              <figcaption className="flex items-center gap-2 p-2 border-t border-line">
                <AutoInput
                  className="!py-1 text-sm"
                  value={f.caption}
                  placeholder="Caption (searchable)"
                  onSave={(v) => saveFileCaption(f.id, v)}
                />
                <button className="tool text-red-600" onClick={() => removeFile(f)} title="Delete file">🗑</button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-ghost" onClick={() => input.current?.click()}>📎 Add image / PDF</button>
        <input
          ref={input}
          type="file"
          accept="image/*,application/pdf"
          multiple
          hidden
          onChange={(e) => onFiles(e.target.files)}
        />
        {busy && <span className="text-sm text-muted">{busy}</span>}
        {err && <span className="text-sm text-red-600">{err}</span>}
      </div>
    </div>
  );
}
