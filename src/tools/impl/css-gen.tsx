"use client";

import { useMemo, useState } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { Button, CopyButton, Pane, Segmented, Toggle } from "@/components/ui/kit";
import { checker } from "@/lib/imageUtil";

function Slider({ label, value, onChange, min, max, step = 1, unit = "" }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string }) {
  return (
    <label className="block">
      <span className="flex justify-between text-[12px] text-muted"><span>{label}</span><span className="font-mono text-fg">{value}{unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-[var(--accent)]" />
    </label>
  );
}
function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-2 text-[12px] text-muted">
      {label}
      <span className="flex items-center gap-1.5"><input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-border" /><code className="font-mono text-[11px]">{value}</code></span>
    </label>
  );
}
function Layout({ controls, preview, css, previewBg = "" }: { controls: React.ReactNode; preview: React.ReactNode; css: string; previewBg?: string }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">{controls}</div>
      <div className="space-y-4">
        <div className={`grid min-h-[320px] place-items-center overflow-hidden rounded-2xl border border-border p-8 ${previewBg || checker}`}>{preview}</div>
        <Pane title="CSS" actions={<CopyButton text={css} />}><pre className="overflow-x-auto p-4 font-mono text-[12.5px]">{css}</pre></Pane>
      </div>
    </div>
  );
}

const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${+a.toFixed(2)})`;
};

function Gradient() {
  const [type, setType] = useState<"linear" | "radial" | "conic">("linear");
  const [angle, setAngle] = useState(135);
  const [stops, setStops] = useState([{ c: "#6d5cff", p: 0 }, { c: "#d946ef", p: 55 }, { c: "#fb923c", p: 100 }]);
  const list = stops.map((s) => `${s.c} ${s.p}%`).join(", ");
  const value = type === "linear" ? `linear-gradient(${angle}deg, ${list})` : type === "radial" ? `radial-gradient(circle at center, ${list})` : `conic-gradient(from ${angle}deg at 50% 50%, ${list})`;
  const css = `background: ${stops[0].c};\nbackground: ${value};`;
  return (
    <Layout
      css={css}
      preview={<div className="h-64 w-full max-w-lg rounded-2xl shadow-lg" style={{ background: value }} />}
      controls={
        <>
          <Segmented value={type} onChange={setType} options={[["linear", "Linear"], ["radial", "Radial"], ["conic", "Conic"]]} />
          {type !== "radial" && <Slider label="Angle" value={angle} onChange={setAngle} min={0} max={360} unit="°" />}
          {stops.map((s, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="color" value={s.c} onChange={(e) => setStops(stops.map((x, j) => (j === i ? { ...x, c: e.target.value } : x)))} className="h-7 w-9 rounded border border-border" />
              <input type="range" min={0} max={100} value={s.p} onChange={(e) => setStops(stops.map((x, j) => (j === i ? { ...x, p: +e.target.value } : x)))} className="flex-1 accent-[var(--accent)]" />
              <span className="w-9 text-right font-mono text-[11px]">{s.p}%</span>
              {stops.length > 2 && <button onClick={() => setStops(stops.filter((_, j) => j !== i))} className="text-faint hover:text-bad"><Trash2 className="h-3.5 w-3.5" /></button>}
            </div>
          ))}
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setStops([...stops, { c: "#22d3ee", p: 100 }])}><Plus className="h-3.5 w-3.5" /> Stop</Button>
            <Button size="sm" onClick={() => setStops(stops.map((s) => ({ ...s, c: `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}` })))}><RefreshCw className="h-3.5 w-3.5" /> Random</Button>
          </div>
        </>
      }
    />
  );
}

interface Shadow { x: number; y: number; blur: number; spread: number; color: string; alpha: number; inset: boolean }
function ShadowGen() {
  const [layers, setLayers] = useState<Shadow[]>([{ x: 0, y: 1, blur: 2, spread: 0, color: "#000000", alpha: 0.06, inset: false }, { x: 0, y: 10, blur: 30, spread: -6, color: "#1e1b4b", alpha: 0.25, inset: false }]);
  const [sel, setSel] = useState(1);
  const [radius, setRadius] = useState(16);
  const value = layers.map((l) => `${l.inset ? "inset " : ""}${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${hexA(l.color, l.alpha)}`).join(",\n    ");
  const L = layers[sel] ?? layers[0];
  const set = (p: Partial<Shadow>) => setLayers(layers.map((l, i) => (i === sel ? { ...l, ...p } : l)));
  return (
    <Layout
      previewBg="bg-[#f1f5f9] dark:bg-[#1e293b]"
      css={`box-shadow:\n    ${value};\nborder-radius: ${radius}px;`}
      preview={<div className="grid h-44 w-64 place-items-center bg-white text-sm font-medium text-slate-500" style={{ boxShadow: value.replace(/\n\s+/g, " "), borderRadius: radius }}>Card</div>}
      controls={
        <>
          <div className="flex flex-wrap gap-1.5">
            {layers.map((_, i) => <button key={i} onClick={() => setSel(i)} className={`rounded-md border px-2 py-0.5 text-[12px] ${i === sel ? "border-accent bg-accent-soft" : "border-border"}`}>Layer {i + 1}</button>)}
            <button onClick={() => { setLayers([...layers, { x: 0, y: 4, blur: 12, spread: 0, color: "#000000", alpha: 0.12, inset: false }]); setSel(layers.length); }} className="rounded-md border border-dashed border-border px-2 py-0.5 text-[12px]">+ Add</button>
            {layers.length > 1 && <button onClick={() => { setLayers(layers.filter((_, i) => i !== sel)); setSel(0); }} className="text-[12px] text-bad">Remove</button>}
          </div>
          <Slider label="X offset" value={L.x} onChange={(x) => set({ x })} min={-50} max={50} unit="px" />
          <Slider label="Y offset" value={L.y} onChange={(y) => set({ y })} min={-50} max={50} unit="px" />
          <Slider label="Blur" value={L.blur} onChange={(blur) => set({ blur })} min={0} max={100} unit="px" />
          <Slider label="Spread" value={L.spread} onChange={(spread) => set({ spread })} min={-50} max={50} unit="px" />
          <Slider label="Opacity" value={L.alpha} onChange={(alpha) => set({ alpha })} min={0} max={1} step={0.01} />
          <Color label="Colour" value={L.color} onChange={(color) => set({ color })} />
          <Toggle checked={L.inset} onChange={(inset) => set({ inset })} label="Inset" />
          <Slider label="Border radius" value={radius} onChange={setRadius} min={0} max={80} unit="px" />
        </>
      }
    />
  );
}

function Radius() {
  const [linked, setLinked] = useState(false);
  const [r, setR] = useState({ tl: 24, tr: 24, br: 24, bl: 24 });
  const [unit, setUnit] = useState<"px" | "%">("px");
  const [elliptical, setElliptical] = useState(false);
  const [r2, setR2] = useState({ tl: 40, tr: 60, br: 40, bl: 60 });
  const set = (k: keyof typeof r, v: number) => setR(linked ? { tl: v, tr: v, br: v, bl: v } : { ...r, [k]: v });
  const same = r.tl === r.tr && r.tr === r.br && r.br === r.bl;
  const value = elliptical ? `${r.tl}% ${r.tr}% ${r.br}% ${r.bl}% / ${r2.tl}% ${r2.tr}% ${r2.br}% ${r2.bl}%` : same ? `${r.tl}${unit}` : `${r.tl}${unit} ${r.tr}${unit} ${r.br}${unit} ${r.bl}${unit}`;
  const max = elliptical || unit === "%" ? 100 : 200;
  return (
    <Layout
      css={`border-radius: ${value};`}
      preview={<div className="h-56 w-72 bg-gradient-to-br from-indigo-500 to-fuchsia-500 shadow-xl" style={{ borderRadius: value }} />}
      controls={
        <>
          <Toggle checked={elliptical} onChange={(v) => { setElliptical(v); if (v) setUnit("%"); }} label="Elliptical corners (8 values)" />
          {!elliptical && <Segmented value={unit} onChange={setUnit} options={[["px", "px"], ["%", "%"]]} />}
          {!elliptical && <Toggle checked={linked} onChange={setLinked} label="Link all corners" />}
          {(["tl", "tr", "br", "bl"] as const).map((k) => <Slider key={k} label={{ tl: "Top left", tr: "Top right", br: "Bottom right", bl: "Bottom left" }[k] + (elliptical ? " (horizontal)" : "")} value={r[k]} onChange={(v) => set(k, v)} min={0} max={max} unit={unit} />)}
          {elliptical && (["tl", "tr", "br", "bl"] as const).map((k) => <Slider key={k + "2"} label={{ tl: "Top left", tr: "Top right", br: "Bottom right", bl: "Bottom left" }[k] + " (vertical)"} value={r2[k]} onChange={(v) => setR2({ ...r2, [k]: v })} min={0} max={100} unit="%" />)}
        </>
      }
    />
  );
}

function Blob() {
  const [seed, setSeed] = useState(7);
  const [points, setPoints] = useState(6);
  const [rand, setRand] = useState(0.35);
  const [c1, setC1] = useState("#6d5cff");
  const [c2, setC2] = useState("#ec4899");
  const path = useMemo(() => {
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const pts = Array.from({ length: points }, (_, i) => {
      const a = (i / points) * Math.PI * 2;
      const r = 100 * (1 - rand / 2 + rnd() * rand);
      return [150 + Math.cos(a) * r, 150 + Math.sin(a) * r];
    });
    // Catmull-Rom → cubic Bézier for a smooth closed shape
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6, c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d + "Z";
  }, [seed, points, rand]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><path d="${path}" fill="url(#g)"/></svg>`;
  return (
    <Layout
      css={svg}
      preview={<div className="w-72" dangerouslySetInnerHTML={{ __html: svg }} />}
      controls={
        <>
          <Slider label="Complexity (points)" value={points} onChange={setPoints} min={3} max={12} />
          <Slider label="Randomness" value={rand} onChange={setRand} min={0} max={0.9} step={0.01} />
          <Color label="Colour 1" value={c1} onChange={setC1} />
          <Color label="Colour 2" value={c2} onChange={setC2} />
          <Button onClick={() => setSeed(Math.floor(Math.random() * 1e6) + 1)}><RefreshCw className="h-3.5 w-3.5" /> New shape</Button>
          <p className="text-xs text-faint">The output is an SVG you can paste inline or save as a .svg file.</p>
        </>
      }
    />
  );
}

function Glass() {
  const [blur, setBlur] = useState(14);
  const [alpha, setAlpha] = useState(0.18);
  const [color, setColor] = useState("#ffffff");
  const [border, setBorder] = useState(0.3);
  const [radius, setRadius] = useState(20);
  const [sat, setSat] = useState(160);
  const css = `background: ${hexA(color, alpha)};\nbackdrop-filter: blur(${blur}px) saturate(${sat}%);\n-webkit-backdrop-filter: blur(${blur}px) saturate(${sat}%);\nborder: 1px solid ${hexA(color, border)};\nborder-radius: ${radius}px;\nbox-shadow: 0 8px 32px rgb(0 0 0 / 0.18);`;
  return (
    <Layout
      previewBg="bg-[radial-gradient(circle_at_20%_30%,#f472b6_0,transparent_40%),radial-gradient(circle_at_80%_70%,#6366f1_0,transparent_45%),radial-gradient(circle_at_60%_20%,#22d3ee_0,transparent_35%),#0f172a]"
      css={css}
      preview={<div className="w-72 p-6 text-white" style={{ background: hexA(color, alpha), backdropFilter: `blur(${blur}px) saturate(${sat}%)`, WebkitBackdropFilter: `blur(${blur}px) saturate(${sat}%)`, border: `1px solid ${hexA(color, border)}`, borderRadius: radius, boxShadow: "0 8px 32px rgb(0 0 0 / 0.18)" }}><div className="text-lg font-semibold">Glass card</div><p className="mt-1 text-sm opacity-80">Frosted glass over a colourful background.</p></div>}
      controls={
        <>
          <Slider label="Blur" value={blur} onChange={setBlur} min={0} max={40} unit="px" />
          <Slider label="Transparency" value={alpha} onChange={setAlpha} min={0} max={1} step={0.01} />
          <Slider label="Saturation" value={sat} onChange={setSat} min={100} max={250} unit="%" />
          <Slider label="Border opacity" value={border} onChange={setBorder} min={0} max={1} step={0.01} />
          <Slider label="Radius" value={radius} onChange={setRadius} min={0} max={48} unit="px" />
          <Color label="Tint" value={color} onChange={setColor} />
        </>
      }
    />
  );
}

function Neu() {
  const [bg, setBg] = useState("#e0e5ec");
  const [dist, setDist] = useState(12);
  const [blur, setBlur] = useState(24);
  const [intensity, setIntensity] = useState(0.18);
  const [radius, setRadius] = useState(28);
  const [shape, setShape] = useState<"flat" | "pressed" | "convex">("flat");
  const n = parseInt(bg.slice(1), 16);
  const adj = (f: number) => `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.max(0, Math.min(255, Math.round(c * f)))).map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  const dark = adj(1 - intensity);
  const light = adj(1 + intensity);
  const shadow = shape === "pressed" ? `inset ${dist}px ${dist}px ${blur}px ${dark}, inset -${dist}px -${dist}px ${blur}px ${light}` : `${dist}px ${dist}px ${blur}px ${dark}, -${dist}px -${dist}px ${blur}px ${light}`;
  const background = shape === "convex" ? `linear-gradient(145deg, ${adj(1.05)}, ${adj(0.92)})` : bg;
  const css = `border-radius: ${radius}px;\nbackground: ${background};\nbox-shadow: ${shadow};`;
  return (
    <Layout
      previewBg=""
      css={css}
      preview={<div className="grid size-full min-h-[320px] place-items-center" style={{ background: bg }}><div className="size-48" style={{ borderRadius: radius, background, boxShadow: shadow }} /></div>}
      controls={
        <>
          <Segmented value={shape} onChange={setShape} options={[["flat", "Flat"], ["pressed", "Pressed"], ["convex", "Convex"]]} />
          <Color label="Background" value={bg} onChange={setBg} />
          <Slider label="Distance" value={dist} onChange={setDist} min={2} max={40} unit="px" />
          <Slider label="Blur" value={blur} onChange={setBlur} min={0} max={80} unit="px" />
          <Slider label="Intensity" value={intensity} onChange={setIntensity} min={0.02} max={0.5} step={0.01} />
          <Slider label="Radius" value={radius} onChange={setRadius} min={0} max={100} unit="px" />
          <p className="text-xs text-faint">Neumorphism has low contrast by design. Don&apos;t rely on it alone for buttons or inputs.</p>
        </>
      }
    />
  );
}

export default function CssGen({ preset }: ToolProps) {
  const k = (preset?.kind as string) ?? "gradient";
  return k === "shadow" ? <ShadowGen /> : k === "radius" ? <Radius /> : k === "blob" ? <Blob /> : k === "glass" ? <Glass /> : k === "neu" ? <Neu /> : <Gradient />;
}
