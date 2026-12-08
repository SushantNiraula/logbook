import { getStroke } from "perfect-freehand";
import type { Item, ShapeItem, Stroke, TextItem } from "./types";

export const CANVAS_W = 1000;

export const COLORS = ["ink", "#2563eb", "#dc2626", "#16a34a", "#ea580c", "#7c3aed", "#0891b2", "#eab308"];
export const SIZES = [2, 3.5, 5, 8, 12];

export function colour(c: string): string {
  return c === "ink" ? "var(--fg)" : c;
}

function pathFrom(points: number[][]): string {
  if (points.length < 2) return "";
  const d = points.reduce<(string | number)[]>(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(+x0.toFixed(1), +y0.toFixed(1), +((x0 + x1) / 2).toFixed(1), +((y0 + y1) / 2).toFixed(1));
      return acc;
    },
    ["M", ...points[0].map((v) => +v.toFixed(1)), "Q"],
  );
  d.push("Z");
  return d.join(" ");
}

export function freehandPath(s: Stroke, simulateOverride?: boolean): string {
  const kind = s.k ?? "pen";
  const simulate = simulateOverride ?? s.p.every((p) => p[2] === 0.5);
  return pathFrom(
    getStroke(s.p, {
      size: kind === "hl" ? s.w * 3 : s.w,
      thinning: kind === "pen" ? 0.55 : 0,
      smoothing: 0.5,
      streamline: 0.45,
      simulatePressure: kind === "pen" ? simulate : false,
      last: true,
    }),
  );
}

function arrowHead(x1: number, y1: number, x2: number, y2: number, w: number): string {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.max(14, w * 4);
  const a1 = ang + Math.PI - 0.45;
  const a2 = ang + Math.PI + 0.45;
  return `M ${x2 + len * Math.cos(a1)} ${y2 + len * Math.sin(a1)} L ${x2} ${y2} L ${x2 + len * Math.cos(a2)} ${y2 + len * Math.sin(a2)}`;
}

export function renderItem(it: Item, key: number | string, simulate?: boolean) {
  if (!it.t || it.t === "free") {
    const s = it as Stroke;
    return (
      <path key={key} d={freehandPath(s, simulate)} fill={colour(s.c)} opacity={s.k === "hl" ? 0.35 : undefined} />
    );
  }
  if (it.t === "text") {
    const t = it as TextItem;
    const lines = t.text.split("\n");
    return (
      <text key={key} x={t.x} y={t.y} fill={colour(t.c)} fontSize={t.s} fontFamily="var(--font-sans)" dominantBaseline="hanging">
        {lines.map((l, i) => (
          <tspan key={i} x={t.x} dy={i === 0 ? 0 : t.s * 1.25}>
            {l || " "}
          </tspan>
        ))}
      </text>
    );
  }
  const s = it as ShapeItem;
  const [x1, y1, x2, y2] = s.a;
  const common = {
    stroke: colour(s.c),
    strokeWidth: s.w * 0.75,
    fill: "none",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  if (s.t === "line") return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} {...common} />;
  if (s.t === "arrow")
    return (
      <g key={key}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} {...common} />
        <path d={arrowHead(x1, y1, x2, y2, s.w)} {...common} />
      </g>
    );
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);
  if (s.t === "rect") return <rect key={key} x={x} y={y} width={w} height={h} rx={2} {...common} />;
  return <ellipse key={key} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...common} />;
}

// ---------------------------------------------------------------- hit testing (eraser, text editing)
function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx - px;
  const cy = ay + t * dy - py;
  return cx * cx + cy * cy;
}

export function textBox(t: TextItem): [number, number, number, number] {
  const lines = t.text.split("\n");
  const w = Math.max(...lines.map((l) => l.length), 1) * t.s * 0.56;
  const h = lines.length * t.s * 1.25;
  return [t.x, t.y, t.x + w, t.y + h];
}

export function hits(it: Item, x: number, y: number, r = 14): boolean {
  const r2 = r * r;
  if (!it.t || it.t === "free") {
    const s = it as Stroke;
    const rr = (r + (s.k === "hl" ? s.w * 1.5 : s.w / 2)) ** 2;
    return s.p.some(([px, py]) => (px - x) ** 2 + (py - y) ** 2 < rr);
  }
  if (it.t === "text") {
    const [a, b, c, d] = textBox(it as TextItem);
    return x >= a - r && x <= c + r && y >= b - r && y <= d + r;
  }
  const [x1, y1, x2, y2] = (it as ShapeItem).a;
  if (it.t === "line" || it.t === "arrow") return segDist2(x, y, x1, y1, x2, y2) < r2;
  if (it.t === "rect") {
    return (
      segDist2(x, y, x1, y1, x2, y1) < r2 ||
      segDist2(x, y, x2, y1, x2, y2) < r2 ||
      segDist2(x, y, x2, y2, x1, y2) < r2 ||
      segDist2(x, y, x1, y2, x1, y1) < r2
    );
  }
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rx = Math.abs(x2 - x1) / 2;
  const ry = Math.abs(y2 - y1) / 2;
  for (let i = 0; i < 48; i++) {
    const a0 = (i / 48) * Math.PI * 2;
    const a1 = ((i + 1) / 48) * Math.PI * 2;
    if (segDist2(x, y, cx + rx * Math.cos(a0), cy + ry * Math.sin(a0), cx + rx * Math.cos(a1), cy + ry * Math.sin(a1)) < r2)
      return true;
  }
  return false;
}

// ---------------------------------------------------------------- shape recognition
/**
 * Turns a roughly drawn straight line, box or ellipse into a clean shape.
 * Small strokes (letters) are never converted.
 */
export function recognise(s: Stroke): ShapeItem | null {
  const pts = s.p;
  if (pts.length < 6) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  if (diag < 90) return null;

  const [sx, sy] = pts[0];
  const [ex, ey] = pts[pts.length - 1];
  const chord = Math.hypot(ex - sx, ey - sy);
  // path length on a thinned copy, so hand jitter doesn't inflate it
  const thin = pts.filter((_, i) => i % 4 === 0 || i === pts.length - 1);
  let pathLen = 0;
  for (let i = 1; i < thin.length; i++) pathLen += Math.hypot(thin[i][0] - thin[i - 1][0], thin[i][1] - thin[i - 1][1]);

  // straight line: almost all of the path is the chord
  if (chord > 90 && chord / pathLen > 0.94) {
    let maxDev = 0;
    for (const [px, py] of pts) maxDev = Math.max(maxDev, Math.sqrt(segDist2(px, py, sx, sy, ex, ey)));
    if (maxDev < chord * 0.07) return { t: "line", c: s.c, w: s.w, a: [sx, sy, ex, ey] };
  }

  // closed shape: ends meet relative to its size
  if (chord > diag * 0.22 || pathLen < diag * 1.8 || w < 40 || h < 40) return null;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = w / 2;
  const ry = h / 2;
  let ellErr = 0;
  let rectErr = 0;
  for (const [px, py] of pts) {
    ellErr += Math.abs(Math.hypot((px - cx) / rx, (py - cy) / ry) - 1);
    const d = Math.min(Math.abs(px - minX), Math.abs(px - maxX), Math.abs(py - minY), Math.abs(py - maxY));
    rectErr += d / Math.min(rx, ry);
  }
  ellErr /= pts.length;
  rectErr /= pts.length;
  if (rectErr < 0.09 && rectErr < ellErr) return { t: "rect", c: s.c, w: s.w, a: [minX, minY, maxX, maxY] };
  if (ellErr < 0.12) return { t: "ellipse", c: s.c, w: s.w, a: [minX, minY, maxX, maxY] };
  return null;
}

/** Bottom of the lowest item, to grow the page while writing near the end. */
export function itemBottom(it: Item): number {
  if (!it.t || it.t === "free") return Math.max(...(it as Stroke).p.map((p) => p[1]));
  if (it.t === "text") return textBox(it as TextItem)[3];
  const a = (it as ShapeItem).a;
  return Math.max(a[1], a[3]);
}
