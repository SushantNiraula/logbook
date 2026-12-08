export type SlotKey = "s1" | "s2" | "work" | "s3" | "s4";

export const SLOTS: { key: SlotKey; name: string; time: string; light?: boolean; fixed?: string }[] = [
  { key: "s1", name: "Slot 1", time: "06:30 – 08:00" },
  { key: "s2", name: "Slot 2", time: "09:00 – 10:30" },
  { key: "work", name: "Work", time: "11:00 – 18:00", fixed: "GarudX" },
  { key: "s3", name: "Slot 3", time: "19:30 – 20:30" },
  { key: "s4", name: "Slot 4", time: "20:30 – 21:30", light: true },
];

export const PLAN_SLOTS = SLOTS.filter((s) => s.key !== "work");

export type SlotStatus = "open" | "done" | "partial" | "skipped";
export type ProofLabel = "M" | "S" | "L" | "A";

export interface Slot {
  id?: string;
  user_id?: string;
  date: string;
  slot: SlotKey;
  planned_area: string;
  planned_task: string;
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

export interface Stroke {
  c: string; // colour
  w: number; // base width
  p: [number, number, number][]; // x, y, pressure (x,y in canvas units, width 1000)
}

export interface Ink {
  id: string;
  idea_id: string | null;
  day_date: string | null;
  title: string;
  strokes: Stroke[];
  width: number;
  height: number;
  created_at: string;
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
  planned_area: slot === "work" ? "GarudX" : "",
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
    { area: "GarudX", items: [{ t: "", done: false }, { t: "", done: false }, { t: "", done: false }] },
    { area: "", items: [{ t: "", done: false }, { t: "", done: false }, { t: "", done: false }] },
    { area: "", items: [{ t: "", done: false }, { t: "", done: false }, { t: "", done: false }] },
  ],
  not_this_week: "",
  review_worked: "",
  review_changed: "",
  review_decisions: "",
  review_checklist: {},
});
