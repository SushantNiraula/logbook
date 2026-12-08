"use client";

import { sb, uid } from "./supabase";
import {
  type CalEvent,
  emptyDay,
  emptySlot,
  emptyWeek,
  isPersonalSlot,
  SLOTS,
  type Day,
  type FileRow,
  type Idea,
  type Ink,
  type Slot,
  type SlotKey,
  type Week,
} from "./types";

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

// ---------------------------------------------------------------- days
export async function loadDay(date: string): Promise<Day> {
  const rows = check(await sb().from("days").select("*").eq("date", date).limit(1));
  return rows?.[0] ? { ...emptyDay(date), ...rows[0] } : emptyDay(date);
}

export async function saveDay(date: string, patch: Partial<Day>): Promise<void> {
  const user_id = await uid();
  check(
    await sb()
      .from("days")
      .upsert({ user_id, date, ...patch }, { onConflict: "user_id,date" }),
  );
}

// ---------------------------------------------------------------- slots
export async function loadSlots(from: string, to: string): Promise<Slot[]> {
  const rows = check(
    await sb().from("slots").select("*").gte("date", from).lte("date", to).order("date"),
  ) as { slot: string }[];
  return rows.filter((r) => isPersonalSlot(r.slot)) as Slot[];
}

export function slotsForDate(all: Slot[], date: string): Record<SlotKey, Slot> {
  const out = {} as Record<SlotKey, Slot>;
  for (const s of SLOTS) out[s.key] = emptySlot(date, s.key);
  for (const r of all) if (r.date === date && isPersonalSlot(r.slot)) out[r.slot] = { ...emptySlot(date, r.slot), ...r };
  return out;
}

export async function saveSlot(date: string, slot: SlotKey, patch: Partial<Slot>): Promise<void> {
  const user_id = await uid();
  check(
    await sb()
      .from("slots")
      .upsert({ user_id, date, slot, ...patch }, { onConflict: "user_id,date,slot" }),
  );
}

// ---------------------------------------------------------------- weeks
export async function loadWeek(week_start: string): Promise<Week> {
  const rows = check(await sb().from("weeks").select("*").eq("week_start", week_start).limit(1));
  if (!rows?.[0]) return emptyWeek(week_start);
  const w = { ...emptyWeek(week_start), ...rows[0] } as Week;
  if (!Array.isArray(w.outcomes) || w.outcomes.length < 3) w.outcomes = emptyWeek(week_start).outcomes;
  // Older weeks were created with a pre-filled "GarudX" area. Clear it when nothing was written under it.
  w.outcomes = w.outcomes.map((o) =>
    o.area === "GarudX" && o.items.every((i) => !i.t.trim() && !i.done) ? { ...o, area: "" } : o,
  );
  return w;
}

export async function saveWeek(week_start: string, patch: Partial<Week>): Promise<void> {
  const user_id = await uid();
  check(
    await sb()
      .from("weeks")
      .upsert({ user_id, week_start, ...patch }, { onConflict: "user_id,week_start" }),
  );
}

// ---------------------------------------------------------------- ideas
export async function listIdeas(): Promise<Idea[]> {
  return check(await sb().from("ideas").select("*").order("created_at", { ascending: false })) as Idea[];
}

export async function loadIdea(id: string): Promise<Idea | null> {
  const rows = check(await sb().from("ideas").select("*").eq("id", id).limit(1)) as Idea[];
  return rows[0] ?? null;
}

export async function createIdea(seed: Partial<Idea> = {}): Promise<Idea> {
  const user_id = await uid();
  const rows = check(await sb().from("ideas").insert({ user_id, ...seed }).select("*")) as Idea[];
  return rows[0];
}

export async function saveIdea(id: string, patch: Partial<Idea>): Promise<void> {
  check(await sb().from("ideas").update(patch).eq("id", id));
}

export async function deleteIdea(id: string): Promise<void> {
  const files = (check(await sb().from("files").select("path").eq("idea_id", id)) ?? []) as { path: string }[];
  if (files.length) await sb().storage.from("files").remove(files.map((f) => f.path));
  check(await sb().from("ideas").delete().eq("id", id));
}

// ---------------------------------------------------------------- sketches
type Owner = { idea_id: string } | { day_date: string };

function ownerCol(owner: Owner): [string, string] {
  return "idea_id" in owner ? ["idea_id", owner.idea_id] : ["day_date", owner.day_date];
}

const SKETCH_COLS = "*, sketch_links(id, day_date, idea_id)";

export async function listSketches(): Promise<Ink[]> {
  return check(await sb().from("inks").select(SKETCH_COLS).order("updated_at", { ascending: false })) as Ink[];
}

export async function loadSketch(id: string): Promise<Ink | null> {
  const rows = check(await sb().from("inks").select(SKETCH_COLS).eq("id", id).limit(1)) as Ink[];
  return rows[0] ?? null;
}

/** Sketches linked to a day or an idea. */
export async function sketchesFor(owner: Owner): Promise<Ink[]> {
  const [col, val] = ownerCol(owner);
  const links = check(await sb().from("sketch_links").select("ink_id").eq(col, val)) as { ink_id: string }[];
  if (!links.length) return [];
  return check(
    await sb()
      .from("inks")
      .select(SKETCH_COLS)
      .in("id", links.map((l) => l.ink_id))
      .order("updated_at", { ascending: false }),
  ) as Ink[];
}

export async function createSketch(link?: Owner, title = ""): Promise<Ink> {
  const user_id = await uid();
  const ink = (check(await sb().from("inks").insert({ user_id, title }).select("*")) as Ink[])[0];
  if (link) await linkSketch(ink.id, link);
  return ink;
}

export async function linkSketch(ink_id: string, link: Owner): Promise<void> {
  const user_id = await uid();
  const res = await sb().from("sketch_links").insert({ user_id, ink_id, ...link });
  if (res.error && !/duplicate key/i.test(res.error.message)) throw new Error(res.error.message);
}

export async function unlinkSketch(linkId: string): Promise<void> {
  check(await sb().from("sketch_links").delete().eq("id", linkId));
}

export async function saveInk(id: string, patch: Partial<Ink>): Promise<void> {
  check(await sb().from("inks").update(patch).eq("id", id));
}

export async function deleteSketch(id: string): Promise<void> {
  check(await sb().from("inks").delete().eq("id", id));
}

export async function ideaTitles(): Promise<{ id: string; no: number; title: string }[]> {
  return check(await sb().from("ideas").select("id,no,title").order("created_at", { ascending: false })) as {
    id: string;
    no: number;
    title: string;
  }[];
}

// ---------------------------------------------------------------- files
export async function listFiles(owner: Owner): Promise<FileRow[]> {
  const [col, val] = ownerCol(owner);
  return check(await sb().from("files").select("*").eq(col, val).order("created_at")) as FileRow[];
}

/** Shrinks large photos before upload (keeps the 1 GB free storage going further). */
async function shrink(file: File): Promise<Blob> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size < 600_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export async function uploadFile(owner: Owner, file: File): Promise<FileRow> {
  const user_id = await uid();
  const body = await shrink(file);
  const type = body === file ? file.type : "image/jpeg";
  const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80) || "file";
  const name = body === file ? safe : safe.replace(/\.\w+$/, "") + ".jpg";
  const path = `${user_id}/${new Date().getFullYear()}/${crypto.randomUUID()}-${name}`;
  const up = await sb().storage.from("files").upload(path, body, { contentType: type, upsert: false });
  if (up.error) throw new Error(up.error.message);
  const rows = check(
    await sb()
      .from("files")
      .insert({ user_id, ...owner, path, name: file.name, mime: type, size: body.size })
      .select("*"),
  ) as FileRow[];
  return rows[0];
}

export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const res = await sb().storage.from("files").createSignedUrls(paths, 60 * 60);
  if (res.error) throw new Error(res.error.message);
  const out: Record<string, string> = {};
  for (const r of res.data) if (r.signedUrl && r.path) out[r.path] = r.signedUrl;
  return out;
}

export async function saveFileCaption(id: string, caption: string): Promise<void> {
  check(await sb().from("files").update({ caption }).eq("id", id));
}

export async function deleteFile(f: FileRow): Promise<void> {
  await sb().storage.from("files").remove([f.path]);
  check(await sb().from("files").delete().eq("id", f.id));
}

// ---------------------------------------------------------------- calendar events
export async function listEvents(from: string, to: string): Promise<CalEvent[]> {
  return check(
    await sb().from("events").select("*").gte("date", from).lte("date", to).order("date").order("start_time", { nullsFirst: true }),
  ) as CalEvent[];
}

export async function createEvent(e: Partial<CalEvent> & { date: string }): Promise<CalEvent> {
  const user_id = await uid();
  return (check(await sb().from("events").insert({ user_id, ...e }).select("*")) as CalEvent[])[0];
}

export async function saveEvent(id: string, patch: Partial<CalEvent>): Promise<void> {
  check(await sb().from("events").update(patch).eq("id", id));
}

export async function deleteEvent(id: string): Promise<void> {
  check(await sb().from("events").delete().eq("id", id));
}

// ---------------------------------------------------------------- search & export
export interface Hit {
  kind: "idea" | "slot" | "day" | "file" | "sketch" | "event";
  id: string;
  ref_date: string;
  title: string;
  snippet: string;
}

export async function search(q: string): Promise<Hit[]> {
  const hits = check(await sb().rpc("search_all", { q })) as Hit[];
  // Hide hits from the retired work slot (titles look like "WORK · …").
  return hits.filter((h) => !(h.kind === "slot" && h.title.startsWith("WORK")));
}

export async function exportAll(): Promise<Blob> {
  const tables = ["weeks", "days", "slots", "ideas", "inks", "sketch_links", "events", "files"] as const;
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), version: 1 };
  for (const t of tables) out[t] = check(await sb().from(t).select("*"));
  return new Blob([JSON.stringify(out, null, 1)], { type: "application/json" });
}
