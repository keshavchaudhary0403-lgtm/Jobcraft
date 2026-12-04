"use client";

import { useEffect, useRef, useState } from "react";
import type { Application } from "@/lib/types";
import { reached } from "@/lib/stages";

/**
 * Where every job went, as a flow chart (Sankey): all jobs start on the left as "Added" and flow along
 * Applied → Interviewing → Offer, peeling off into where they stopped: not applied yet, waiting to hear,
 * still interviewing, rejected or withdrawn. Ribbon thickness = number of jobs. Hover a ribbon for its numbers.
 */

type NodeId = "added" | "applied" | "notApplied" | "interviewing" | "waiting" | "offer" | "inInterviews" | "rejected" | "withdrawn";
const META: Record<NodeId, { label: string; color: string; order: number; col?: number }> = {
  added: { label: "Added", color: "var(--brand)", order: 0, col: 0 },
  applied: { label: "Applied", color: "#2f7fd0", order: 0, col: 1 },
  notApplied: { label: "Not applied yet", color: "var(--clay)", order: 1, col: 1 },
  interviewing: { label: "Interviewing", color: "var(--plum)", order: 0, col: 2 },
  waiting: { label: "Waiting to hear", color: "#f5a524", order: 1, col: 2 },
  offer: { label: "Offer", color: "var(--good)", order: 0, col: 3 },
  inInterviews: { label: "In interviews", color: "#2bb8a6", order: 1, col: 3 },
  rejected: { label: "Rejected", color: "var(--bad)", order: 2 },
  withdrawn: { label: "Withdrawn", color: "var(--faint)", order: 3 },
};
const PATH: NodeId[] = ["added", "applied", "interviewing", "offer"];
// Darker text for the light colours, so labels stay readable on white.
const INK: Partial<Record<NodeId, string>> = { notApplied: "var(--clay-ink)", waiting: "#a15c00", inInterviews: "#0e7f71", applied: "var(--ocean)" };
const ink = (id: NodeId) => INK[id] ?? META[id].color;
const STOP: Partial<Record<string, NodeId>> = { saved: "notApplied", applied: "waiting", interviewing: "inInterviews" };

const H = 250, NODE = 14, GAP = 36, LABEL_W = 128, TOP = 10, MIN_NODE = 6;

export function JobSankey({ jobs }: { jobs: Application[] }) {
  // Drawn at the card's real width, so text stays at its true size on any screen.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(420, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Count the flows.
  const flow = new Map<string, number>();
  const add = (s: NodeId, t: NodeId) => flow.set(`${s}>${t}`, (flow.get(`${s}>${t}`) ?? 0) + 1);
  for (const a of jobs) {
    const r = reached(a);
    for (let i = 0; i < r; i++) add(PATH[i], PATH[i + 1]);
    const at = PATH[r];
    if (a.status === "rejected") add(at, "rejected");
    else if (a.status === "withdrawn") add(at, "withdrawn");
    else if (STOP[a.status]) add(at, STOP[a.status]!);
  }
  const links = [...flow].map(([k, v]) => { const [s, t] = k.split(">") as [NodeId, NodeId]; return { s, t, v }; });

  // Nodes that carry jobs, and their columns (endings sit one column after the furthest stage they come from).
  const value = new Map<NodeId, number>([["added", jobs.length]]);
  for (const l of links) value.set(l.t, (value.get(l.t) ?? 0) + l.v);
  const ids = [...value.keys()].filter((id) => (value.get(id) ?? 0) > 0);
  const col = new Map<NodeId, number>();
  for (const id of ids) if (META[id].col != null) col.set(id, META[id].col!);
  for (const id of ids) if (META[id].col == null) col.set(id, 1 + Math.max(...links.filter((l) => l.t === id).map((l) => col.get(l.s) ?? 0)));
  const cols = Math.max(...ids.map((id) => col.get(id)!));

  // Layout: columns spread across the width (room for the last labels), nodes stacked top-down in each column.
  const x = (c: number) => (cols ? (c / cols) * (W - LABEL_W - NODE) : 0);
  const byCol = Array.from({ length: cols + 1 }, (_, c) => ids.filter((id) => col.get(id) === c).sort((p, q) => META[p].order - META[q].order));
  const k = Math.min(...byCol.filter((n) => n.length).map((n) => (H - TOP * 2 - GAP * (n.length - 1)) / n.reduce((t, id) => t + value.get(id)!, 0)));
  const pos = new Map<NodeId, { x: number; y: number; h: number }>();
  byCol.forEach((n) => {
    let y = TOP;
    for (const id of n) {
      const h = Math.max(MIN_NODE, value.get(id)! * k);
      pos.set(id, { x: x(col.get(id)!), y, h });
      y += h + GAP;
    }
  });

  // Ribbons: stacked at each end in the order of the node at the other end, so they don't cross needlessly.
  const outY = new Map<NodeId, number>(), inY = new Map<NodeId, number>();
  const ordered = [...links].sort((p, q) => pos.get(p.s)!.y - pos.get(q.s)!.y || pos.get(p.t)!.y - pos.get(q.t)!.y);
  const ribbons = ordered.map((l) => {
    const s = pos.get(l.s)!, t = pos.get(l.t)!, th = Math.max(MIN_NODE / 2, l.v * k);
    const sy = s.y + (outY.get(l.s) ?? 0), ty = t.y + (inY.get(l.t) ?? 0);
    outY.set(l.s, (outY.get(l.s) ?? 0) + th);
    inY.set(l.t, (inY.get(l.t) ?? 0) + th);
    const x0 = s.x + NODE, x1 = t.x, xm = (x0 + x1) / 2;
    return { ...l, d: `M${x0},${sy} C${xm},${sy} ${xm},${ty} ${x1},${ty} L${x1},${ty + th} C${xm},${ty + th} ${xm},${sy + th} ${x0},${sy + th} Z`, x0, x1 };
  });

  const pct = (id: NodeId) => {
    const i = PATH.indexOf(id);
    if (i < 1) return null;
    const from = value.get(PATH[i - 1]) ?? 0;
    return from ? Math.round(((value.get(id) ?? 0) / from) * 100) : 0;
  };

  return (
    <div ref={box} className="w-full">
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="sankey block overflow-visible" role="img" aria-label="Where your jobs went">
      <defs>
        {ribbons.map((r, i) => (
          <linearGradient key={i} id={`sk${i}`} gradientUnits="userSpaceOnUse" x1={r.x0} x2={r.x1}>
            <stop offset="0" stopColor={META[r.t].color} stopOpacity=".38" />
            <stop offset="1" stopColor={META[r.t].color} stopOpacity=".62" />
          </linearGradient>
        ))}
      </defs>
      {ribbons.map((r, i) => (
        <path key={i} d={r.d} fill={`url(#sk${i})`} className="sankey-link" data-tip={`${META[r.s].label} → ${META[r.t].label}: ${r.v} job${r.v === 1 ? "" : "s"}`} />
      ))}
      {ids.map((id) => {
        const p = pos.get(id)!, v = value.get(id)!, share = pct(id);
        const ly = Math.min(Math.max(p.y + p.h / 2, 16), H - 18);
        return (
          <g key={id} data-tip={`${META[id].label}: ${v} job${v === 1 ? "" : "s"}${share != null ? ` (${share}% of the step before)` : ""}`}>
            <rect x={p.x} y={p.y} width={NODE} height={p.h} rx={4} fill={META[id].color} />
            <text x={p.x + NODE + 7} y={ly - 2} className="sankey-label" style={{ fontSize: 19, fontWeight: 700, fill: "var(--ink)" }}>
              {v}
              {share != null && <tspan dx={6} style={{ fontSize: 12.5, fontWeight: 700, fill: ink(id) }}>{share}%</tspan>}
            </text>
            <text x={p.x + NODE + 7} y={ly + 14} className="sankey-label" style={{ fontSize: 12.5, fontWeight: 700, fill: ink(id) }}>{META[id].label}</text>
          </g>
        );
      })}
    </svg>
    </div>
  );
}
