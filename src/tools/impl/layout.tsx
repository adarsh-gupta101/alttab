"use client";

import { useState } from "react";
import clsx from "clsx";
import { Minus, Plus } from "lucide-react";
import type { ToolProps } from "..";
import { Button, CopyButton, NumberInput, Pane, Select, TextInput } from "@/components/ui/kit";

const COLORS = ["#6d5cff", "#ec4899", "#f97316", "#22c55e", "#06b6d4", "#eab308", "#8b5cf6", "#ef4444", "#14b8a6", "#3b82f6", "#a855f7", "#f43f5e"];

function Flex() {
  const [p, setP] = useState({ direction: "row", wrap: "nowrap", justify: "flex-start", align: "stretch", alignContent: "normal", gap: 12 });
  const [items, setItems] = useState(4);
  const [grow, setGrow] = useState<number[]>([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const set = (k: string, v: string | number) => setP({ ...p, [k]: v });
  const css = `.container {\n  display: flex;\n  flex-direction: ${p.direction};\n  flex-wrap: ${p.wrap};\n  justify-content: ${p.justify};\n  align-items: ${p.align};${p.wrap !== "nowrap" ? `\n  align-content: ${p.alignContent};` : ""}\n  gap: ${p.gap}px;\n}${grow.slice(0, items).some((g) => g) ? "\n" + grow.slice(0, items).map((g, i) => (g ? `\n.item-${i + 1} { flex-grow: ${g}; }` : "")).join("") : ""}`;
  const tw = ["flex", { row: "flex-row", "row-reverse": "flex-row-reverse", column: "flex-col", "column-reverse": "flex-col-reverse" }[p.direction], p.wrap === "wrap" ? "flex-wrap" : p.wrap === "wrap-reverse" ? "flex-wrap-reverse" : "", { "flex-start": "justify-start", "flex-end": "justify-end", center: "justify-center", "space-between": "justify-between", "space-around": "justify-around", "space-evenly": "justify-evenly" }[p.justify], { stretch: "items-stretch", "flex-start": "items-start", "flex-end": "items-end", center: "items-center", baseline: "items-baseline" }[p.align], `gap-[${p.gap}px]`].filter(Boolean).join(" ");
  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <Select label="direction" value={p.direction} onChange={(v) => set("direction", v)} options={["row", "row-reverse", "column", "column-reverse"].map((x) => [x, x] as [string, string])} />
        <Select label="wrap" value={p.wrap} onChange={(v) => set("wrap", v)} options={["nowrap", "wrap", "wrap-reverse"].map((x) => [x, x] as [string, string])} />
        <Select label="justify-content" value={p.justify} onChange={(v) => set("justify", v)} options={["flex-start", "flex-end", "center", "space-between", "space-around", "space-evenly"].map((x) => [x, x] as [string, string])} />
        <Select label="align-items" value={p.align} onChange={(v) => set("align", v)} options={["stretch", "flex-start", "flex-end", "center", "baseline"].map((x) => [x, x] as [string, string])} />
        {p.wrap !== "nowrap" && <Select label="align-content" value={p.alignContent} onChange={(v) => set("alignContent", v)} options={["normal", "flex-start", "flex-end", "center", "space-between", "space-around", "stretch"].map((x) => [x, x] as [string, string])} />}
        <NumberInput label="gap px" value={p.gap} onChange={(v) => set("gap", v)} min={0} max={80} />
        <div className="flex items-center gap-2 text-[12px] text-muted">Items <Button size="sm" onClick={() => setItems(Math.max(1, items - 1))}><Minus className="h-3 w-3" /></Button><b className="text-fg">{items}</b><Button size="sm" onClick={() => setItems(Math.min(12, items + 1))}><Plus className="h-3 w-3" /></Button></div>
        <p className="text-[11.5px] text-faint">Click an item to cycle its flex-grow (0 → 1 → 2).</p>
      </div>
      <div className="space-y-4">
        <div className="h-[340px] overflow-auto rounded-2xl border-2 border-dashed border-border bg-surface-2 p-3" style={{ display: "flex", flexDirection: p.direction as never, flexWrap: p.wrap as never, justifyContent: p.justify, alignItems: p.align, alignContent: p.alignContent, gap: p.gap }}>
          {Array.from({ length: items }, (_, i) => (
            <button key={i} onClick={() => setGrow(grow.map((g, j) => (j === i ? (g + 1) % 3 : g)))} className="grid min-h-12 min-w-16 place-items-center rounded-lg px-3 text-sm font-bold text-white shadow" style={{ background: COLORS[i], flexGrow: grow[i], height: p.align === "stretch" ? undefined : 40 + (i % 3) * 18 }}>
              {i + 1}{grow[i] ? <span className="ml-1 text-[10px] opacity-80">grow {grow[i]}</span> : null}
            </button>
          ))}
        </div>
        <Pane title="CSS" actions={<CopyButton text={css} />}><pre className="p-4 font-mono text-[12.5px]">{css}</pre></Pane>
        <Pane title="Tailwind" actions={<CopyButton text={tw} />}><p className="p-4 font-mono text-[12.5px]">{tw}</p></Pane>
      </div>
    </div>
  );
}

function Grid() {
  const [cols, setCols] = useState("1fr 2fr 1fr");
  const [rows, setRows] = useState("80px 1fr 60px");
  const [gap, setGap] = useState(12);
  const nCols = cols.trim().split(/\s+(?![^(]*\))/).length;
  const nRows = rows.trim().split(/\s+(?![^(]*\))/).length;
  const [areas, setAreas] = useState<{ name: string; c1: number; r1: number; c2: number; r2: number }[]>([
    { name: "header", c1: 1, r1: 1, c2: 4, r2: 2 }, { name: "sidebar", c1: 1, r1: 2, c2: 2, r2: 3 }, { name: "main", c1: 2, r1: 2, c2: 4, r2: 3 }, { name: "footer", c1: 1, r1: 3, c2: 4, r2: 4 },
  ]);
  const [drag, setDrag] = useState<{ c: number; r: number } | null>(null);
  const [hover, setHover] = useState<{ c: number; r: number } | null>(null);
  const [name, setName] = useState("box");

  const template = Array.from({ length: nRows }, (_, r) => `"${Array.from({ length: nCols }, (_, c) => areas.find((a) => c + 1 >= a.c1 && c + 1 < a.c2 && r + 1 >= a.r1 && r + 1 < a.r2)?.name ?? ".").join(" ")}"`).join("\n    ");
  const css = `.container {\n  display: grid;\n  grid-template-columns: ${cols};\n  grid-template-rows: ${rows};\n  grid-template-areas:\n    ${template};\n  gap: ${gap}px;\n}\n${areas.map((a) => `.${a.name} { grid-area: ${a.name}; }`).join("\n")}`;
  const sel = drag && hover ? { c1: Math.min(drag.c, hover.c), r1: Math.min(drag.r, hover.r), c2: Math.max(drag.c, hover.c) + 1, r2: Math.max(drag.r, hover.r) + 1 } : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <label className="block text-[12px] text-muted">Columns<TextInput value={cols} onChange={(e) => setCols(e.target.value)} className="mt-1 w-full font-mono" /></label>
        <label className="block text-[12px] text-muted">Rows<TextInput value={rows} onChange={(e) => setRows(e.target.value)} className="mt-1 w-full font-mono" /></label>
        <NumberInput label="gap px" value={gap} onChange={setGap} min={0} max={60} />
        <label className="block text-[12px] text-muted">Name for the next area<TextInput value={name} onChange={(e) => setName(e.target.value.replace(/[^\w-]/g, ""))} className="mt-1 w-full font-mono" /></label>
        <p className="text-[11.5px] text-faint">Drag across cells in the preview to create a named area.</p>
        <div className="space-y-1">{areas.map((a, i) => <div key={i} className="flex items-center justify-between rounded-md bg-surface-2 px-2 py-1 text-[12px]"><span className="flex items-center gap-2"><span className="h-3 w-3 rounded" style={{ background: COLORS[i % COLORS.length] }} />{a.name}</span><button onClick={() => setAreas(areas.filter((_, j) => j !== i))} className="text-faint hover:text-bad">remove</button></div>)}</div>
      </div>
      <div className="space-y-4">
        <div className="relative h-[360px] rounded-2xl border-2 border-dashed border-border bg-surface-2 p-2 select-none" onMouseLeave={() => { setDrag(null); setHover(null); }}>
          <div className="absolute inset-2" style={{ display: "grid", gridTemplateColumns: cols, gridTemplateRows: rows, gap }}>
            {Array.from({ length: nCols * nRows }, (_, i) => {
              const c = (i % nCols) + 1;
              const r = Math.floor(i / nCols) + 1;
              const inSel = sel && c >= sel.c1 && c < sel.c2 && r >= sel.r1 && r < sel.r2;
              return <div key={i} onMouseDown={() => { setDrag({ c, r }); setHover({ c, r }); }} onMouseEnter={() => drag && setHover({ c, r })} onMouseUp={() => { if (sel && name) setAreas([...areas.filter((a) => a.name !== name), { name, ...sel }]); setDrag(null); setHover(null); setName(`box${areas.length + 2}`); }} className={clsx("rounded border border-dashed border-border-strong", inSel && "bg-accent/20")} style={{ gridColumn: c, gridRow: r }} />;
            })}
            {areas.map((a, i) => <div key={a.name} className="pointer-events-none grid place-items-center rounded-lg text-sm font-semibold text-white opacity-90" style={{ gridColumn: `${a.c1} / ${a.c2}`, gridRow: `${a.r1} / ${a.r2}`, background: COLORS[i % COLORS.length] }}>{a.name}</div>)}
          </div>
        </div>
        <Pane title="CSS" actions={<CopyButton text={css} />}><pre className="overflow-x-auto p-4 font-mono text-[12.5px]">{css}</pre></Pane>
      </div>
    </div>
  );
}

export default function LayoutTool({ preset }: ToolProps) {
  return preset?.kind === "grid" ? <Grid /> : <Flex />;
}
