"use client";

import { memo } from "react";
import { CANVAS_W, itemBottom, renderItem } from "@/lib/sketch";
import type { Ink } from "@/lib/types";

/** Read-only thumbnail of a sketch, cropped to the part that has content. */
export default memo(function SketchPreview({ ink, maxH = 260 }: { ink: Ink; maxH?: number }) {
  const items = Array.isArray(ink.strokes) ? ink.strokes : [];
  const bottom = items.length ? Math.min(ink.height || 900, Math.max(...items.map(itemBottom)) + 40) : 300;
  return (
    <svg
      viewBox={`0 0 ${CANVAS_W} ${Math.max(200, bottom)}`}
      className="w-full block bg-paper"
      style={{ maxHeight: maxH }}
      preserveAspectRatio="xMidYMin meet"
    >
      {items.map((it, i) => renderItem(it, i))}
      {!items.length && (
        <text x={CANVAS_W / 2} y={150} textAnchor="middle" fill="var(--muted)" fontSize="36">
          empty sketch
        </text>
      )}
    </svg>
  );
});
