"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { saveInk } from "@/lib/data";
import { tracked } from "@/lib/saving";
import { CANVAS_W, COLORS, SIZES, colour, hits, itemBottom, recognise, renderItem, textBox } from "@/lib/sketch";
import type { Background, Ink, Item, ShapeItem, Stroke, TextItem } from "@/lib/types";

const PALM_MS = 600; // ignore touches this long after any pen activity

type Tool = "pen" | "marker" | "hl" | "line" | "arrow" | "rect" | "ellipse" | "text" | "erase";

const TOOLS: { k: Tool; icon: string; tip: string }[] = [
  { k: "pen", icon: "✒", tip: "Pen (pressure)" },
  { k: "marker", icon: "🖊", tip: "Marker (even width)" },
  { k: "hl", icon: "▮", tip: "Highlighter" },
  { k: "line", icon: "╱", tip: "Line" },
  { k: "arrow", icon: "→", tip: "Arrow" },
  { k: "rect", icon: "▭", tip: "Rectangle" },
  { k: "ellipse", icon: "◯", tip: "Ellipse" },
  { k: "text", icon: "T", tip: "Text box (type or paste)" },
  { k: "erase", icon: "⌫", tip: "Eraser" },
];

const Items = memo(function Items({ items }: { items: Item[] }) {
  return <>{items.map((it, i) => renderItem(it, i))}</>;
});

export function Grid({ id, bg, height }: { id: string; bg: Background; height: number }) {
  if (bg === "blank") return null;
  const pid = `bg-${bg}-${id}`;
  return (
    <>
      <defs>
        {bg === "dots" && (
          <pattern id={pid} width="25" height="25" patternUnits="userSpaceOnUse">
            <circle cx="12.5" cy="12.5" r="1.1" fill="var(--grid)" />
          </pattern>
        )}
        {bg === "grid" && (
          <pattern id={pid} width="25" height="25" patternUnits="userSpaceOnUse">
            <path d="M 25 0 L 0 0 0 25" fill="none" stroke="var(--grid)" strokeWidth="0.8" />
          </pattern>
        )}
        {bg === "lines" && (
          <pattern id={pid} width={CANVAS_W} height="34" patternUnits="userSpaceOnUse">
            <line x1="0" y1="33" x2={CANVAS_W} y2="33" stroke="var(--grid)" strokeWidth="0.9" />
          </pattern>
        )}
      </defs>
      <rect width={CANVAS_W} height={height} fill={`url(#${pid})`} />
    </>
  );
}

export default function SketchCanvas({ ink }: { ink: Ink }) {
  const [items, setItems] = useState<Item[]>(Array.isArray(ink.strokes) ? ink.strokes : []);
  const [height, setHeight] = useState(ink.height || 900);
  const [bg, setBg] = useState<Background>(ink.bg ?? "dots");
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("ink");
  const [size, setSize] = useState(3.5);
  const [autoShape, setAutoShape] = useState(true);
  const [fingerDraws, setFingerDraws] = useState(false);
  const [live, setLive] = useState<{ it: Item; sim: boolean } | null>(null);
  const [preview, setPreview] = useState<Item[] | null>(null);
  const [editing, setEditing] = useState<{ index: number | null; x: number; y: number; text: string; k: number } | null>(null);
  const [full, setFull] = useState(false);

  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drawing = useRef<{ id: number; it: Item; sim: boolean } | null>(null);
  const erasing = useRef<Item[] | null>(null);
  const lastPen = useRef(0);
  const touchScroll = useRef<{ id: number; y: number } | null>(null);
  const undoStack = useRef<Item[][]>([]);
  const redoStack = useRef<Item[][]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const raf = useRef(0);

  const scheduleSave = useCallback(
    (next: Item[], h: number) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void tracked(saveInk(ink.id, { strokes: next, height: h })), 800);
    },
    [ink.id],
  );

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    },
    [],
  );

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  function commit(next: Item[], h = height) {
    undoStack.current.push(items);
    if (undoStack.current.length > 80) undoStack.current.shift();
    redoStack.current = [];
    let hh = h;
    const bottom = next.length ? Math.max(...next.map(itemBottom)) : 0;
    if (bottom > hh - 140) {
      hh = Math.ceil((bottom + 400) / 100) * 100; // grow the page as you write near the end
      setHeight(hh);
    }
    setItems(next);
    scheduleSave(next, hh);
  }

  function toLocal(e: { clientX: number; clientY: number }): [number, number] {
    const r = svgRef.current!.getBoundingClientRect();
    const k = CANVAS_W / r.width;
    return [Math.round((e.clientX - r.left) * k * 10) / 10, Math.round((e.clientY - r.top) * k * 10) / 10];
  }

  function startText(x: number, y: number) {
    const k = svgRef.current!.getBoundingClientRect().width / CANVAS_W;
    const idx = items.findIndex((it) => it.t === "text" && hits(it, x, y, 4));
    if (idx >= 0) {
      const t = items[idx] as TextItem;
      setEditing({ index: idx, x: t.x, y: t.y, text: t.text, k });
    } else {
      setEditing({ index: null, x, y, text: "", k });
    }
  }

  function finishText() {
    const e = editing;
    setEditing(null);
    if (!e) return;
    const text = e.text.replace(/\s+$/, "");
    if (e.index !== null) {
      const old = items[e.index] as TextItem;
      if (text === old.text) return;
      const next = items.slice();
      if (!text) next.splice(e.index, 1);
      else next[e.index] = { ...old, text };
      commit(next);
    } else if (text) {
      const t: TextItem = { t: "text", c: color, s: Math.round(18 + size * 3), x: e.x, y: e.y, text };
      commit([...items, t]);
    }
  }

  function down(e: React.PointerEvent<SVGSVGElement>) {
    if (editing) return;
    const isPen = e.pointerType === "pen";
    const isTouch = e.pointerType === "touch";
    if (isPen) lastPen.current = performance.now();
    if (isTouch && !fingerDraws) {
      if (performance.now() - lastPen.current < PALM_MS || drawing.current) return;
      touchScroll.current = { id: e.pointerId, y: e.clientY };
      return;
    }
    e.preventDefault();
    const [x, y] = toLocal(e);
    if (tool === "text") {
      startText(x, y);
      return;
    }
    svgRef.current?.setPointerCapture(e.pointerId);
    const eraserTip = isPen && (e.button === 5 || (e.buttons & 32) === 32);
    if (tool === "erase" || eraserTip) {
      erasing.current = items.filter((it) => !hits(it, x, y));
      drawing.current = { id: e.pointerId, it: { c: "erase", w: 0, p: [] }, sim: false };
      setPreview(erasing.current);
      return;
    }
    if (tool === "line" || tool === "arrow" || tool === "rect" || tool === "ellipse") {
      const sh: ShapeItem = { t: tool, c: color, w: size, a: [x, y, x, y] };
      drawing.current = { id: e.pointerId, it: sh, sim: false };
      setLive({ it: sh, sim: false });
      return;
    }
    const p = isPen ? Math.max(0.05, e.pressure || 0.5) : 0.5;
    const st: Stroke = { k: tool, c: tool === "hl" && color === "ink" ? "#eab308" : color, w: size, p: [[x, y, p]] };
    drawing.current = { id: e.pointerId, it: st, sim: !isPen };
    setLive({ it: { ...st, p: [...st.p] }, sim: !isPen });
  }

  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType === "pen") lastPen.current = performance.now();
    const ts = touchScroll.current;
    if (ts && ts.id === e.pointerId) {
      if (performance.now() - lastPen.current < PALM_MS) return;
      const scroller = full ? wrapRef.current : null;
      if (scroller) scroller.scrollBy(0, ts.y - e.clientY);
      else window.scrollBy(0, ts.y - e.clientY);
      ts.y = e.clientY;
      return;
    }
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    e.preventDefault();
    const events = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent];
    const it = d.it;
    if ("p" in it && it.c === "erase") {
      let cur = erasing.current ?? items;
      for (const ev of events) {
        const [x, y] = toLocal(ev);
        cur = cur.filter((x2) => !hits(x2, x, y));
      }
      erasing.current = cur;
    } else if (it.t && it.t !== "free" && it.t !== "text") {
      const [x, y] = toLocal(events[events.length - 1] ?? e);
      (it as ShapeItem).a = [(it as ShapeItem).a[0], (it as ShapeItem).a[1], x, y];
    } else {
      for (const ev of events) {
        const [x, y] = toLocal(ev);
        const p = e.pointerType === "pen" ? Math.max(0.05, ev.pressure || 0.5) : 0.5;
        (it as Stroke).p.push([x, y, p]);
      }
    }
    if (!raf.current)
      raf.current = requestAnimationFrame(() => {
        raf.current = 0;
        const cur = drawing.current;
        if (!cur) return;
        if ("p" in cur.it && cur.it.c === "erase") setPreview(erasing.current);
        else if ("p" in cur.it) setLive({ it: { ...cur.it, p: [...(cur.it as Stroke).p] }, sim: cur.sim });
        else setLive({ it: { ...(cur.it as ShapeItem), a: [...(cur.it as ShapeItem).a] as ShapeItem["a"] }, sim: false });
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
    const it = d.it;
    if ("p" in it && it.c === "erase") {
      const next = erasing.current ?? items;
      erasing.current = null;
      if (next.length !== items.length) commit(next);
      return;
    }
    if (it.t && it.t !== "free") {
      const a = (it as ShapeItem).a;
      if (Math.hypot(a[2] - a[0], a[3] - a[1]) < 6) return; // a tap, not a shape
      commit([...items, it]);
      return;
    }
    const st = it as Stroke;
    if (st.p.length === 1) {
      const [x, y, p] = st.p[0];
      st.p.push([x + 0.1, y + 0.1, p]);
    }
    const shape = autoShape && st.k !== "hl" ? recognise(st) : null;
    commit([...items, shape ?? st]);
  }

  function undo() {
    const prev = undoStack.current.pop();
    if (!prev) return;
    redoStack.current.push(items);
    setItems(prev);
    scheduleSave(prev, height);
  }

  function redo() {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(items);
    setItems(next);
    scheduleSave(next, height);
  }

  function addSpace() {
    const h = height + 500;
    setHeight(h);
    scheduleSave(items, h);
  }

  function changeBg(b: Background) {
    setBg(b);
    void tracked(saveInk(ink.id, { bg: b }));
  }

  function clearAll() {
    if (!items.length || !confirm("Clear everything on this sketch? (Undo can bring it back.)")) return;
    commit([]);
  }

  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await wrapRef.current?.requestFullscreen();
    } catch {
      /* fullscreen not allowed here */
    }
  }

  // keyboard: undo/redo, escape out of text
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (editing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const shown = preview ?? items;
  const editBox = (() => {
    if (!editing) return null;
    const k = editing.k;
    const fs = (editing.index !== null ? (items[editing.index] as TextItem).s : 18 + size * 3) * k;
    return { left: editing.x * k, top: editing.y * k, fontSize: fs };
  })();

  return (
    <div ref={wrapRef} className={`card overflow-hidden ${full ? "!rounded-none overflow-y-auto bg-bg" : ""}`}>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 px-2 py-2 border-b border-line bg-panel">
        <div className="flex items-center gap-0.5">
          {TOOLS.map((t) => (
            <button key={t.k} className={`tool ${tool === t.k ? "tool-on" : ""}`} onClick={() => setTool(t.k)} title={t.tip}>
              {t.icon}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {COLORS.map((c) => (
            <button
              key={c}
              className={`w-6 h-6 rounded-full border-2 ${color === c ? "border-accent scale-110" : "border-line"}`}
              style={{ background: colour(c) }}
              onClick={() => setColor(c)}
              title="Colour"
            />
          ))}
          <label className="w-6 h-6 rounded-full border-2 border-dashed border-line overflow-hidden cursor-pointer" title="Custom colour">
            <input
              type="color"
              className="opacity-0 w-6 h-6"
              value={color.startsWith("#") ? color : "#000000"}
              onChange={(e) => setColor(e.target.value)}
            />
          </label>
        </div>
        <div className="flex items-center gap-0.5">
          {SIZES.map((s) => (
            <button key={s} className={`tool ${size === s ? "tool-on" : ""}`} onClick={() => setSize(s)} title={`Width ${s}`}>
              <span className="inline-block rounded-full bg-current" style={{ width: s + 2, height: s + 2 }} />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-0.5">
          <button className="tool" onClick={undo} title="Undo (Ctrl+Z)">↶</button>
          <button className="tool" onClick={redo} title="Redo (Ctrl+Shift+Z)">↷</button>
          <button className="tool" onClick={addSpace} title="Add space below">＋</button>
          <button className="tool" onClick={toggleFull} title="Full screen">{full ? "🗗" : "⛶"}</button>
          <button className="tool" onClick={clearAll} title="Clear all">✕</button>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted">
          <select className="bg-transparent border border-line rounded-md px-1 py-0.5" value={bg} onChange={(e) => changeBg(e.target.value as Background)} title="Background">
            <option value="dots">dots</option>
            <option value="grid">grid</option>
            <option value="lines">lines</option>
            <option value="blank">blank</option>
          </select>
          <label className="flex items-center gap-1" title="Straighten rough lines, boxes and circles">
            <input type="checkbox" checked={autoShape} onChange={(e) => setAutoShape(e.target.checked)} /> auto-shape
          </label>
          <label className="flex items-center gap-1" title="Let fingers draw (no stylus)">
            <input type="checkbox" checked={fingerDraws} onChange={(e) => setFingerDraws(e.target.checked)} /> finger draws
          </label>
        </div>
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${CANVAS_W} ${height}`}
          className="w-full block bg-paper select-none"
          style={{ touchAction: "none", aspectRatio: `${CANVAS_W} / ${height}`, cursor: tool === "text" ? "text" : "crosshair" }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onContextMenu={(e) => e.preventDefault()}
        >
          <Grid id={ink.id} bg={bg} height={height} />
          <Items items={editing?.index != null ? shown.filter((_, i) => i !== editing.index) : shown} />
          {live && renderItem(live.it, "live", live.sim)}
          {tool === "text" &&
            items.map((it, i) => {
              if (it.t !== "text" || i === editing?.index) return null;
              const [a, b, c, d] = textBox(it);
              return (
                <rect key={`tb${i}`} x={a - 4} y={b - 4} width={c - a + 8} height={d - b + 8}
                  fill="none" stroke="var(--accent)" strokeDasharray="4 4" strokeWidth="1" />
              );
            })}
        </svg>
        {editing && editBox && (
          <textarea
            autoFocus
            className="absolute bg-panel/90 border border-accent rounded p-1 outline-none resize"
            style={{
              left: editBox.left,
              top: editBox.top,
              fontSize: editBox.fontSize,
              lineHeight: 1.25,
              color: colour(editing.index !== null ? (items[editing.index] as TextItem).c : color),
              minWidth: 160,
              minHeight: editBox.fontSize * 1.6,
            }}
            value={editing.text}
            placeholder="Type or paste…"
            onChange={(e) => setEditing({ ...editing, text: e.target.value })}
            onBlur={finishText}
            onKeyDown={(e) => {
              if (e.key === "Escape") (e.target as HTMLTextAreaElement).blur();
            }}
          />
        )}
      </div>
    </div>
  );
}
