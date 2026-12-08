"use client";

import { getStroke } from "perfect-freehand";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { Ink, Stroke } from "@/lib/types";
import { saveInk } from "@/lib/data";
import { tracked } from "@/lib/saving";

const W = 1000; // logical canvas width; height grows in steps
const COLORS = ["ink", "#2563eb", "#dc2626", "#16a34a"];
const SIZES = [3, 5, 9];
const PALM_MS = 600; // ignore touches this long after any pen activity

type Tool = "pen" | "erase";

function pathFrom(points: number[][]): string {
  if (points.length < 2) return "";
  const d = points.reduce<(string | number)[]>(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ["M", ...points[0], "Q"],
  );
  d.push("Z");
  return d.join(" ");
}

function strokePath(s: Stroke, simulate: boolean): string {
  return pathFrom(
    getStroke(s.p, {
      size: s.w,
      thinning: 0.55,
      smoothing: 0.5,
      streamline: 0.45,
      simulatePressure: simulate,
      last: true,
    }),
  );
}

const StrokeView = memo(function StrokeView({ s }: { s: Stroke }) {
  const simulate = s.p.every((p) => p[2] === 0.5);
  return <path d={strokePath(s, simulate)} fill={s.c === "ink" ? "var(--fg)" : s.c} />;
});

export default function InkPad({
  ink,
  onDelete,
  onTitle,
}: {
  ink: Ink;
  onDelete?: () => void;
  onTitle?: (t: string) => void;
}) {
  const [strokes, setStrokes] = useState<Stroke[]>(Array.isArray(ink.strokes) ? ink.strokes : []);
  const [height, setHeight] = useState(ink.height || 700);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("ink");
  const [size, setSize] = useState(5);
  const [fingerDraws, setFingerDraws] = useState(false);
  const [live, setLive] = useState<{ s: Stroke; sim: boolean } | null>(null);
  const [preview, setPreview] = useState<Stroke[] | null>(null);
  const [title, setTitle] = useState(ink.title ?? "");

  const svgRef = useRef<SVGSVGElement>(null);
  const drawing = useRef<{ id: number; stroke: Stroke; simulate: boolean } | null>(null);
  const lastPen = useRef(0);
  const touchScroll = useRef<{ id: number; y: number } | null>(null);
  const history = useRef<Stroke[][]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const raf = useRef(0);

  const scheduleSave = useCallback(
    (next: Stroke[], h: number) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void tracked(saveInk(ink.id, { strokes: next, height: h })), 900);
    },
    [ink.id],
  );

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);

  function commit(next: Stroke[], h = height) {
    history.current.push(strokes);
    if (history.current.length > 60) history.current.shift();
    setStrokes(next);
    scheduleSave(next, h);
  }

  function toLocal(e: { clientX: number; clientY: number }): [number, number] {
    const r = svgRef.current!.getBoundingClientRect();
    const k = W / r.width;
    return [Math.round((e.clientX - r.left) * k * 10) / 10, Math.round((e.clientY - r.top) * k * 10) / 10];
  }

  function eraseAt(x: number, y: number, list: Stroke[]): Stroke[] {
    const r2 = 14 * 14;
    return list.filter((s) => !s.p.some(([px, py]) => (px - x) ** 2 + (py - y) ** 2 < r2));
  }

  const erasing = useRef<Stroke[] | null>(null);

  function down(e: React.PointerEvent<SVGSVGElement>) {
    const isPen = e.pointerType === "pen";
    const isTouch = e.pointerType === "touch";
    if (isPen) lastPen.current = performance.now();
    if (isTouch && !fingerDraws) {
      // Palm: ignore while the pen is active. Finger: scroll the page manually.
      if (performance.now() - lastPen.current < PALM_MS || drawing.current) return;
      touchScroll.current = { id: e.pointerId, y: e.clientY };
      return;
    }
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    const [x, y] = toLocal(e);
    const eraserTip = isPen && (e.button === 5 || (e.buttons & 32) === 32);
    if (tool === "erase" || eraserTip) {
      erasing.current = eraseAt(x, y, strokes);
      drawing.current = { id: e.pointerId, stroke: { c: "erase", w: 0, p: [] }, simulate: false };
      setLive(null);
      setPreview(erasing.current);
      return;
    }
    const p = isPen ? Math.max(0.05, e.pressure || 0.5) : 0.5;
    const stroke: Stroke = { c: color, w: size, p: [[x, y, p]] };
    drawing.current = { id: e.pointerId, stroke, simulate: !isPen };
    setLive({ s: { ...stroke, p: [...stroke.p] }, sim: !isPen });
  }

  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType === "pen") lastPen.current = performance.now();
    const ts = touchScroll.current;
    if (ts && ts.id === e.pointerId) {
      if (performance.now() - lastPen.current < PALM_MS) return;
      window.scrollBy(0, ts.y - e.clientY);
      ts.y = e.clientY;
      return;
    }
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    e.preventDefault();
    const events = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent];
    if (d.stroke.c === "erase") {
      let cur = erasing.current ?? strokes;
      for (const ev of events) {
        const [x, y] = toLocal(ev);
        cur = eraseAt(x, y, cur);
      }
      erasing.current = cur;
      if (!raf.current)
        raf.current = requestAnimationFrame(() => {
          raf.current = 0;
          setPreview(erasing.current);
        });
      return;
    }
    for (const ev of events) {
      const [x, y] = toLocal(ev);
      const p = e.pointerType === "pen" ? Math.max(0.05, ev.pressure || 0.5) : 0.5;
      d.stroke.p.push([x, y, p]);
    }
    if (!raf.current)
      raf.current = requestAnimationFrame(() => {
        raf.current = 0;
        const cur = drawing.current;
        if (cur) setLive({ s: { ...cur.stroke, p: [...cur.stroke.p] }, sim: cur.simulate });
      });
  }

  function up(e: React.PointerEvent<SVGSVGElement>) {
    if (touchScroll.current?.id === e.pointerId) {
      touchScroll.current = null;
      return;
    }
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    drawing.current = null;
    setLive(null);
    setPreview(null);
    if (d.stroke.c === "erase") {
      const next = erasing.current ?? strokes;
      erasing.current = null;
      if (next.length !== strokes.length) commit(next);
      return;
    }
    if (d.stroke.p.length === 1) {
      const [x, y, p] = d.stroke.p[0];
      d.stroke.p.push([x + 0.1, y + 0.1, p]); // a dot
    }
    const next = [...strokes, d.stroke];
    let h = height;
    const maxY = Math.max(...d.stroke.p.map((q) => q[1]));
    if (maxY > height - 120) {
      h = height + 400; // grow the page when writing near the bottom
      setHeight(h);
    }
    commit(next, h);
  }

  function undo() {
    const prev = history.current.pop();
    if (!prev) return;
    setStrokes(prev);
    scheduleSave(prev, height);
  }

  function addSpace() {
    const h = height + 400;
    setHeight(h);
    scheduleSave(strokes, h);
  }

  function clearAll() {
    if (!strokes.length || !confirm("Clear this whole page of handwriting?")) return;
    commit([]);
  }

  const shown = preview ?? strokes;

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-line bg-panel">
        <input
          className="bg-transparent outline-none font-medium min-w-0 flex-1"
          placeholder="Sketch title (searchable)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => {
            if (title !== ink.title) {
              onTitle?.(title);
              void tracked(saveInk(ink.id, { title }));
            }
          }}
        />
        <div className="flex items-center gap-1">
          <button className={`tool ${tool === "pen" ? "tool-on" : ""}`} onClick={() => setTool("pen")} title="Pen">✎</button>
          <button className={`tool ${tool === "erase" ? "tool-on" : ""}`} onClick={() => setTool("erase")} title="Eraser">⌫</button>
        </div>
        <div className="flex items-center gap-1">
          {COLORS.map((c) => (
            <button
              key={c}
              className={`w-6 h-6 rounded-full border-2 ${color === c && tool === "pen" ? "border-accent" : "border-transparent"}`}
              style={{ background: c === "ink" ? "var(--fg)" : c }}
              onClick={() => {
                setColor(c);
                setTool("pen");
              }}
              title="Colour"
            />
          ))}
        </div>
        <div className="flex items-center gap-1">
          {SIZES.map((s) => (
            <button key={s} className={`tool ${size === s ? "tool-on" : ""}`} onClick={() => setSize(s)} title={`Width ${s}`}>
              <span className="inline-block rounded-full bg-current" style={{ width: s + 2, height: s + 2 }} />
            </button>
          ))}
        </div>
        <button className="tool" onClick={undo} title="Undo">↶</button>
        <button className="tool" onClick={addSpace} title="Add space">＋</button>
        <label className="flex items-center gap-1 text-xs text-muted" title="Let fingers draw (no stylus)">
          <input type="checkbox" checked={fingerDraws} onChange={(e) => setFingerDraws(e.target.checked)} />
          finger
        </label>
        <button className="tool" onClick={clearAll} title="Clear">✕</button>
        {onDelete && (
          <button className="tool text-red-600" onClick={() => confirm("Delete this sketch?") && onDelete()} title="Delete sketch">
            🗑
          </button>
        )}
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${height}`}
        className="w-full block bg-paper select-none"
        style={{ touchAction: "none", aspectRatio: `${W} / ${height}` }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          <pattern id={`dots-${ink.id}`} width="25" height="25" patternUnits="userSpaceOnUse">
            <circle cx="12.5" cy="12.5" r="1.1" fill="var(--grid)" />
          </pattern>
        </defs>
        <rect width={W} height={height} fill={`url(#dots-${ink.id})`} />
        {shown.map((s, i) => (
          <StrokeView key={i} s={s} />
        ))}
        {live && <path d={strokePath(live.s, live.sim)} fill={live.s.c === "ink" ? "var(--fg)" : live.s.c} />}
      </svg>
    </div>
  );
}
