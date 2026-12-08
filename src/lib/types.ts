/** Personal time slots. Change names and times here. */
export type SlotKey = "s1" | "s2" | "s3" | "s4";

export const SLOTS: { key: SlotKey; name: string; time: string; light?: boolean }[] = [
  { key: "s1", name: "Slot 1", time: "06:30 – 08:00" },
  { key: "s2", name: "Slot 2", time: "09:00 – 10:30" },
  { key: "s3", name: "Slot 3", time: "19:30 – 20:30" },
  { key: "s4", name: "Slot 4", time: "20:30 – 21:30", light: true },
];

const SLOT_KEYS = new Set<string>(SLOTS.map((s) => s.key));
/** True for the personal slots shown in the app. Old rows (e.g. the retired "work" slot) stay in the database but are hidden. */
export const isPersonalSlot = (k: string): k is SlotKey => SLOT_KEYS.has(k);

export type SlotStatus = "open" | "done" | "partial" | "skipped";
export type ProofLabel = "M" | "S" | "L" | "A";

export interface Slot {
  id?: string;
  user_id?: string;
  date: string;
  slot: SlotKey;
  planned_area: string;
  planned_task: string;
  planned_by?: "me" | "ai";
  area: string;
  did: string;
  proof: string;
  proof_label: ProofLabel | null;
  next: string;
  status: SlotStatus;
}

export interface Day {
  id?: string;
  date: string;
  top1: string;
  top1_done: boolean;
  sleep_h: number | null;
  energy: number | null;
  capture: string;
  tomorrow: string;
  notes: string;
  shutdown: Record<string, boolean>;
}

export interface OutcomeItem {
  t: string;
  done: boolean;
}
export interface Outcome {
  area: string;
  items: OutcomeItem[];
}

export interface Week {
  id?: string;
  week_start: string;
  deadline: string;
  outcomes: Outcome[];
  not_this_week: string;
  review_worked: string;
  review_changed: string;
  review_decisions: string;
  review_checklist: Record<string, boolean>;
}

export type IdeaStatus = "later" | "promote" | "drop" | "done";

export interface Idea {
  id: string;
  no: number;
  title: string;
  area: string;
  status: IdeaStatus;
  source: string;
  idea: string;
  problem: string;
  know: string;
  unknown: string;
  smallest_test: string;
  cost: string;
  body: string;
  decision_date: string | null;
  decision_reason: string;
  first_step: string;
  created_at: string;
  updated_at: string;
}

/** Freehand stroke. Version-1 strokes have no `t` and no `k` (pen). */
export interface Stroke {
  t?: "free";
  k?: "pen" | "marker" | "hl";
  c: string; // colour, or "ink" for the theme's text colour
  w: number; // base width in canvas units (canvas is 1000 wide)
  p: [number, number, number][]; // x, y, pressure
}

export interface ShapeItem {
  t: "line" | "arrow" | "rect" | "ellipse";
  c: string;
  w: number;
  a: [number, number, number, number]; // x1, y1, x2, y2
}

export interface TextItem {
  t: "text";
  c: string;
  s: number; // font size
  x: number;
  y: number; // top-left
  text: string;
}

export type Item = Stroke | ShapeItem | TextItem;

export type Background = "dots" | "grid" | "lines" | "blank";

export interface SketchLink {
  id: string;
  day_date: string | null;
  idea_id: string | null;
}

export interface Ink {
  id: string;
  idea_id: string | null;
  day_date: string | null;
  title: string;
  strokes: Item[];
  width: number;
  height: number;
  bg: Background;
  created_at: string;
  updated_at: string;
  sketch_links?: SketchLink[];
}

export interface FileRow {
  id: string;
  idea_id: string | null;
  day_date: string | null;
  path: string;
  name: string;
  mime: string;
  size: number;
  caption: string;
  created_at: string;
}

export const emptySlot = (date: string, slot: SlotKey): Slot => ({
  date,
  slot,
  planned_area: "",
  planned_task: "",
  area: "",
  did: "",
  proof: "",
  proof_label: null,
  next: "",
  status: "open",
});

export const emptyDay = (date: string): Day => ({
  date,
  top1: "",
  top1_done: false,
  sleep_h: null,
  energy: null,
  capture: "",
  tomorrow: "",
  notes: "",
  shutdown: {},
});

export const emptyWeek = (week_start: string): Week => ({
  week_start,
  deadline: "",
  outcomes: [
    { area: "", items: [{ t: "", done: false }, { t: "", done: false }, { t: "", done: false }] },
    { area: "", items: [{ t: "", done: false }, { t: "", done: false }, { t: "", done: false }] },
    { area: "", items: [{ t: "", done: false }, { t: "", done: false }, { t: "", done: false }] },
  ],
  not_this_week: "",
  review_worked: "",
  review_changed: "",
  review_decisions: "",
  review_checklist: {},
});

export type EventKind = "exam" | "meeting" | "appointment" | "deadline" | "travel" | "other";

export interface CalEvent {
  id: string;
  title: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  kind: EventKind;
  location: string;
  notes: string;
  created_by: "me" | "ai";
}

export const EVENT_KINDS: { k: EventKind; label: string; color: string }[] = [
  { k: "exam", label: "Exam", color: "#dc2626" },
  { k: "deadline", label: "Deadline", color: "#ea580c" },
  { k: "meeting", label: "Meeting", color: "#2563eb" },
  { k: "appointment", label: "Appointment", color: "#7c3aed" },
  { k: "travel", label: "Travel", color: "#0891b2" },
  { k: "other", label: "Other", color: "#6b7079" },
];

export function kindColor(k: EventKind): string {
  return EVENT_KINDS.find((x) => x.k === k)?.color ?? "#6b7079";
}
