"use client";

import { useCallback, useState } from "react";
import { Segmented, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

type Mode = "flow" | "sequence";
const SAMPLES: Record<Mode, string> = {
  flow: `# One edge chain per line:  A -> B -> C   (label an edge with  A -> B : label)
Browser -> CDN -> Edge function
Edge function -> DNS resolver
Edge function -> Cache
CDN -> Static assets`,
  sequence: `# Sender -> Receiver: message   (use --> for replies)
Browser -> API: POST /login
API -> DB: SELECT user
DB --> API: row
API --> Browser: 200 + JWT
Browser -> API: GET /me (Bearer)`,
};

class Grid {
  g: string[][] = [];
  set(x: number, y: number, c: string) {
    while (this.g.length <= y) this.g.push([]);
    const row = this.g[y];
    while (row.length <= x) row.push(" ");
    const cur = row[x];
    const lines = "─│┼";
    if ((cur === "─" && c === "│") || (cur === "│" && c === "─") || (cur === "┼" && lines.includes(c))) row[x] = "┼";
    else row[x] = c;
  }
  text(x: number, y: number, s: string) { [...s].forEach((c, i) => this.set(x + i, y, c)); }
  toString() { return this.g.map((r) => r.join("").trimEnd()).join("\n"); }
}

function flow(src: string, ascii: boolean) {
  const edges: [string, string, string][] = [];
  const nodes: string[] = [];
  const add = (n: string) => { if (!nodes.includes(n)) nodes.push(n); };
  for (const line of src.split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith("#")) continue;
    const [chain, label = ""] = l.split(/\s*:\s*(?=[^>]*$)/);
    const parts = chain.split(/\s*-+>\s*/).map((s) => s.trim()).filter(Boolean);
    parts.forEach(add);
    for (let i = 0; i < parts.length - 1; i++) edges.push([parts[i], parts[i + 1], i === parts.length - 2 ? label : ""]);
  }
  if (!nodes.length) return "";
  // layer = longest path from a root (cycles are broken by visit order)
  // drop back edges (found by DFS) so cycles don't inflate the layering
  const back = new Set<number>();
  const state = new Map<string, 1 | 2>();
  const dfs = (n: string) => {
    state.set(n, 1);
    edges.forEach(([a, b], i) => { if (a !== n) return; if (state.get(b) === 1) back.add(i); else if (!state.has(b)) dfs(b); });
    state.set(n, 2);
  };
  nodes.forEach((n) => { if (!state.has(n)) dfs(n); });
  const layer = new Map<string, number>(nodes.map((n) => [n, 0]));
  for (let k = 0; k < nodes.length; k++) edges.forEach(([a, b], i) => { if (!back.has(i) && layer.get(b)! < layer.get(a)! + 1) layer.set(b, layer.get(a)! + 1); });
  const layers: string[][] = [];
  nodes.forEach((n) => (layers[layer.get(n)!] ??= []).push(n));
  for (let i = 0; i < layers.length; i++) layers[i] ??= [];
  const BW = (n: string) => n.length + 4, GAP = 4, BH = 3, VGAP = 4;
  const pos = new Map<string, { x: number; y: number; w: number }>();
  const widths = layers.map((L) => (L ?? []).reduce((s, n) => s + BW(n), 0) + GAP * ((L?.length ?? 1) - 1));
  const maxW = Math.max(...widths);
  layers.forEach((L, li) => { let x = Math.floor((maxW - widths[li]) / 2); (L ?? []).forEach((n) => { pos.set(n, { x, y: li * (BH + VGAP), w: BW(n) }); x += BW(n) + GAP; }); });
  const G = new Grid();
  const [tl, tr, bl, br, h, v] = ascii ? ["+", "+", "+", "+", "-", "|"] : ["┌", "┐", "└", "┘", "─", "│"];
  for (const [n, p] of pos) {
    G.text(p.x, p.y, tl + h.repeat(p.w - 2) + tr);
    G.text(p.x, p.y + 1, `${v} ${n} ${v}`);
    G.text(p.x, p.y + 2, bl + h.repeat(p.w - 2) + br);
  }
  const usedOut = new Map<string, number>();
  const taken = new Set<string>();
  for (const [a, b, label] of edges) {
    const A = pos.get(a)!, B = pos.get(b)!;
    const k = usedOut.get(a) ?? 0;
    usedOut.set(a, k + 1);
    const x2 = B.x + Math.floor(B.w / 2);
    let x1 = Math.min(Math.max(x2, A.x + 2), A.x + A.w - 3);
    while (taken.has(`${a}:${x1}`) && x1 < A.x + A.w - 3) x1 += 2;
    taken.add(`${a}:${x1}`);
    if (B.y > A.y) {
      const y1 = A.y + BH, yMid = B.y - 2;
      for (let y = y1; y < yMid; y++) G.set(x1, y, v);
      if (x1 !== x2) { const [s, e] = x1 < x2 ? [x1, x2] : [x2, x1]; for (let x = s; x <= e; x++) G.set(x, yMid, h); G.set(x1, yMid, ascii ? "+" : x1 < x2 ? "└" : "┘"); G.set(x2, yMid, ascii ? "+" : x1 < x2 ? "┐" : "┌"); }
      else G.set(x1, yMid, v);
      G.set(x2, B.y - 1, ascii ? "v" : "▼");
      if (label) G.text(Math.max(x1, x2) + 2, yMid - 1, label);
    } else {
      // back / same-layer edge: route on the right side
      const right = Math.max(...[...pos.values()].map((p) => p.x + p.w)) + 2 + k;
      G.text(A.x + A.w, A.y + 1, h.repeat(right - A.x - A.w));
      for (let y = Math.min(A.y, B.y) + 1; y <= Math.max(A.y, B.y) + 1; y++) G.set(right, y, v);
      G.text(B.x + B.w, B.y + 1, (ascii ? "<" : "◀") + h.repeat(right - B.x - B.w - 1));
      const top = Math.min(A.y, B.y) + 1, bot = Math.max(A.y, B.y) + 1;
      G.g[top][right] = ascii ? "+" : "┐";
      G.g[bot][right] = ascii ? "+" : "┘";
      if (label) G.text(right + 2, Math.floor((A.y + B.y) / 2) + 1, label);
    }
  }
  return G.toString();
}

function sequence(src: string, ascii: boolean) {
  const msgs: { a: string; b: string; text: string; reply: boolean }[] = [];
  const parts: string[] = [];
  for (const line of src.split(/\r?\n/)) {
    const m = /^\s*([^#-][^-]*?)\s*(-->|->)\s*([^:]+?)\s*(?::\s*(.*))?$/.exec(line);
    if (!m) continue;
    for (const p of [m[1], m[3]]) if (!parts.includes(p)) parts.push(p);
    msgs.push({ a: m[1], b: m[3], text: m[4] ?? "", reply: m[2] === "-->" });
  }
  if (!parts.length) return "";
  const colW = parts.map((p, i) => Math.max(p.length + 4, ...msgs.filter((m) => Math.min(parts.indexOf(m.a), parts.indexOf(m.b)) === i && Math.abs(parts.indexOf(m.a) - parts.indexOf(m.b)) === 1).map((m) => m.text.length + 6), 14));
  const cx: number[] = [];
  let x = 0;
  parts.forEach((p, i) => { cx.push(x + Math.floor((p.length + 4) / 2)); x += colW[i]; });
  const G = new Grid();
  const [tl, tr, bl, br, h, v] = ascii ? ["+", "+", "+", "+", "-", "|"] : ["┌", "┐", "└", "┘", "─", "│"];
  const box = (y: number) => parts.forEach((p, i) => { const bx = cx[i] - Math.floor((p.length + 4) / 2); G.text(bx, y, tl + h.repeat(p.length + 2) + tr); G.text(bx, y + 1, `${v} ${p} ${v}`); G.text(bx, y + 2, bl + h.repeat(p.length + 2) + br); });
  box(0);
  const bottom = 3 + msgs.length * 2 + 1;
  parts.forEach((_, i) => { for (let y = 3; y < bottom; y++) G.set(cx[i], y, ascii ? "|" : "┆"); });
  msgs.forEach((m, k) => {
    const y = 4 + k * 2;
    const a = cx[parts.indexOf(m.a)], b = cx[parts.indexOf(m.b)];
    if (a === b) { G.text(a + 1, y - 1, `${h}${h}┐ ${m.text}`.replace("┐", ascii ? "+" : "┐")); G.text(a + 1, y, `${ascii ? "<" : "◀"}${h}┘`.replace("┘", ascii ? "+" : "┘")); return; }
    const [s, e] = a < b ? [a, b] : [b, a];
    const dash = m.reply ? (ascii ? "." : "╌") : h;
    for (let i = s + 1; i < e; i++) G.set(i, y, dash);
    G.set(a < b ? e - 1 : s + 1, y, a < b ? (ascii ? ">" : "▶") : (ascii ? "<" : "◀"));
    G.text(s + 2, y - 1, m.text);
  });
  box(bottom);
  return G.toString();
}

export default function AsciiDiagram() {
  const [mode, setMode] = useState<Mode>("flow");
  const [ascii, setAscii] = useState(false);
  const run = useCallback((input: string) => {
    const out = mode === "flow" ? flow(input, ascii) : sequence(input, ascii);
    return out ? { output: out } : { output: "", note: { kind: "error", text: "No edges found. Use  A -> B  lines." } } as const;
  }, [mode, ascii]);
  return (
    <div key={mode}>
      <Transform id={`ascii-diagram-${mode}`} sample={SAMPLES[mode]} run={run} inputTitle="Diagram text" outputTitle="ASCII diagram (paste into code comments, READMEs, PRs)" downloadName="diagram.txt"
        options={<><Segmented value={mode} onChange={setMode} size="sm" options={[["flow", "Flowchart"], ["sequence", "Sequence"]]} /><Toggle checked={ascii} onChange={setAscii} label="Pure ASCII (no box-drawing chars)" /></>} />
    </div>
  );
}
