"use client";

import { useMemo, useState } from "react";
import { converter, formatHex, formatHsl, parse, wcagContrast, type Oklch } from "culori";
import { Shuffle } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, Pane, Segmented, TextInput } from "@/components/ui/kit";

const toOklch = converter("oklch");
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const L = [0.975, 0.935, 0.885, 0.81, 0.71, 0.62, 0.54, 0.46, 0.39, 0.32, 0.25];

function scale(base: Oklch) {
  return STEPS.map((s, i) => {
    const c = base.c * (1 - Math.abs(L[i] - 0.6) * (L[i] > 0.6 ? 1.6 : 0.8));
    return { step: s, hex: formatHex({ mode: "oklch", l: L[i], c: Math.max(0, c), h: base.h ?? 0 }) };
  });
}

type Harmony = "shades" | "complementary" | "analogous" | "triadic" | "split" | "tetradic" | "monochrome";

export default function Palette() {
  const [base, setBase] = usePref("palette:base", "#6d5cff");
  const [name, setName] = usePref("palette:name", "brand");
  const [harmony, setHarmony] = useState<Harmony>("shades");
  const [fmt, setFmt] = useState<"tailwind" | "css" | "scss" | "json">("tailwind");
  const c = parse(base);
  const ok = c ? (toOklch(c) as Oklch) : null;

  const palettes = useMemo(() => {
    if (!ok) return [];
    const h = ok.h ?? 0;
    const rot = (d: number) => ({ ...ok, h: (h + d + 360) % 360 });
    const sets: Record<Harmony, [string, Oklch][]> = {
      shades: [[name, ok]],
      complementary: [[name, ok], ["complement", rot(180)]],
      analogous: [["left", rot(-30)], [name, ok], ["right", rot(30)]],
      triadic: [[name, ok], ["triad-2", rot(120)], ["triad-3", rot(240)]],
      split: [[name, ok], ["split-1", rot(150)], ["split-2", rot(210)]],
      tetradic: [[name, ok], ["tetrad-2", rot(90)], ["tetrad-3", rot(180)], ["tetrad-4", rot(270)]],
      monochrome: [[name, ok], ["neutral", { ...ok, c: Math.min(0.02, ok.c) }]],
    };
    return sets[harmony].map(([n, col]) => ({ name: n, shades: scale(col) }));
  }, [ok, harmony, name]);

  const out = useMemo(() => {
    if (fmt === "tailwind") return `// tailwind.config.js → theme.extend.colors\n${palettes.map((p) => `${p.name}: {\n${p.shades.map((s) => `  ${s.step}: "${s.hex}",`).join("\n")}\n},`).join("\n")}\n\n/* Tailwind v4: @theme { ${palettes[0]?.shades.slice(0, 2).map((s) => `--color-${palettes[0].name}-${s.step}: ${s.hex};`).join(" ")} … } */`;
    if (fmt === "css") return `:root {\n${palettes.flatMap((p) => p.shades.map((s) => `  --${p.name}-${s.step}: ${s.hex};`)).join("\n")}\n}`;
    if (fmt === "scss") return palettes.flatMap((p) => p.shades.map((s) => `$${p.name}-${s.step}: ${s.hex};`)).join("\n");
    return JSON.stringify(Object.fromEntries(palettes.map((p) => [p.name, Object.fromEntries(p.shades.map((s) => [s.step, s.hex]))])), null, 2);
  }, [palettes, fmt]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3 shadow-card">
        <input type="color" value={c ? formatHex(c) : "#000000"} onChange={(e) => setBase(e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-border" />
        <TextInput value={base} onChange={(e) => setBase(e.target.value)} className="w-36 font-mono" />
        <TextInput value={name} onChange={(e) => setName(e.target.value.replace(/\s+/g, "-").toLowerCase())} className="w-28" placeholder="name" />
        <Button size="sm" onClick={() => setBase(formatHex({ mode: "oklch", l: 0.6, c: 0.12 + Math.random() * 0.1, h: Math.random() * 360 }))}><Shuffle className="h-3.5 w-3.5" /> Random</Button>
        <Segmented value={harmony} onChange={setHarmony} options={[["shades", "Shades"], ["complementary", "Complement"], ["analogous", "Analogous"], ["triadic", "Triadic"], ["split", "Split"], ["tetradic", "Tetradic"], ["monochrome", "+ Neutral"]]} />
      </div>
      {palettes.map((p) => (
        <div key={p.name}>
          <div className="mb-1.5 text-[12px] font-semibold text-muted">{p.name}</div>
          <div className="grid grid-cols-11 overflow-hidden rounded-xl border border-border shadow-card">
            {p.shades.map((s) => {
              const light = wcagContrast(s.hex, "#fff") > wcagContrast(s.hex, "#000");
              return (
                <button key={s.step} onClick={() => navigator.clipboard.writeText(s.hex)} title={`Copy ${s.hex} · ${formatHsl(parse(s.hex)!)}`} className="group flex h-24 flex-col justify-end p-1.5 text-left transition hover:scale-y-105" style={{ background: s.hex, color: light ? "#fff" : "#111" }}>
                  <span className="text-[11px] font-semibold">{s.step}</span>
                  <span className="font-mono text-[9.5px] opacity-80">{s.hex}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <Pane title={<Segmented size="sm" value={fmt} onChange={setFmt} options={[["tailwind", "Tailwind"], ["css", "CSS variables"], ["scss", "SCSS"], ["json", "JSON"]]} />} actions={<CopyButton text={out} />}>
        <pre className="max-h-80 overflow-auto p-4 font-mono text-[12px]">{out}</pre>
      </Pane>
      <p className="text-xs text-faint">Shades are spaced evenly in OKLCH lightness, so each step looks equally different. Click a swatch to copy it.</p>
    </div>
  );
}
