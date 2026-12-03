"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { ArrowLeftRight, Check, X } from "lucide-react";
import { converter, formatHex, parse, wcagContrast, type Oklch } from "culori";
import { usePref } from "@/lib/storage";
import { Button, TextInput } from "@/components/ui/kit";

const toOklch = converter("oklch");

/** Nudge the foreground's lightness until it reaches the target ratio. */
function suggest(fg: string, bg: string, target: number) {
  const f = parse(fg);
  if (!f) return null;
  const ok = toOklch(f) as Oklch;
  const bgL = (toOklch(parse(bg)!) as Oklch).l;
  const dir = bgL > 0.5 ? -1 : 1;
  for (let l = ok.l; l >= 0 && l <= 1; l += dir * 0.005) {
    const hex = formatHex({ ...ok, l });
    if (wcagContrast(hex, bg) >= target) return hex;
  }
  return null;
}

export default function Contrast() {
  const [fg, setFg] = usePref("contrast:fg", "#7c7c8a");
  const [bg, setBg] = usePref("contrast:bg", "#ffffff");
  const valid = !!parse(fg) && !!parse(bg);
  const ratio = valid ? wcagContrast(fg, bg) : 0;
  const checks = [
    ["AA", "Normal text", 4.5], ["AA", "Large text (18pt / 14pt bold)", 3], ["AAA", "Normal text", 7], ["AAA", "Large text", 4.5], ["AA", "UI components & graphics", 3],
  ] as const;
  const fix = useMemo(() => (valid ? { aa: suggest(fg, bg, 4.5), aaa: suggest(fg, bg, 7) } : null), [fg, bg, valid]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        {[["Text colour", fg, setFg], ["Background", bg, setBg]].map(([l, v, set], i) => (
          <label key={l as string} className={clsx("block", i === 1 && "sm:order-3")}>
            <span className="mb-1 block text-[12px] text-muted">{l as string}</span>
            <div className="flex gap-2">
              <input type="color" value={parse(v as string) ? formatHex(parse(v as string)!) : "#000000"} onChange={(e) => (set as (s: string) => void)(e.target.value)} className="h-10 w-12 cursor-pointer rounded border border-border" />
              <TextInput value={v as string} onChange={(e) => (set as (s: string) => void)(e.target.value)} className="!h-10 flex-1 font-mono" />
            </div>
          </label>
        ))}
        <Button onClick={() => { setFg(bg); setBg(fg); }} className="sm:order-2"><ArrowLeftRight className="h-4 w-4" /></Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <div className="overflow-hidden rounded-2xl border border-border shadow-card" style={{ background: bg, color: fg }}>
          <div className="space-y-3 p-8">
            <p className="text-3xl font-bold">Large heading text</p>
            <p className="text-base">Normal body text should be easy to read for everyone, including people with low vision or a dim screen in bright sunlight.</p>
            <p className="text-sm">Small text: captions, labels and helper text.</p>
            <button className="rounded-lg border-2 px-4 py-1.5 text-sm font-semibold" style={{ borderColor: fg }}>Button</button>
          </div>
        </div>
        <div className="space-y-3">
          <div className="rounded-2xl border border-border bg-surface p-5 text-center shadow-card">
            <div className="text-[11px] tracking-wide text-faint uppercase">Contrast ratio</div>
            <div className={clsx("font-mono text-5xl font-bold", ratio >= 7 ? "text-ok" : ratio >= 4.5 ? "text-ok" : ratio >= 3 ? "text-warn" : "text-bad")}>{ratio.toFixed(2)}:1</div>
          </div>
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {checks.map(([lvl, what, min]) => (
              <div key={lvl + what} className="flex items-center gap-3 px-3.5 py-2 text-[13px]">
                {ratio >= min ? <Check className="h-4 w-4 text-ok" /> : <X className="h-4 w-4 text-bad" />}
                <span className="w-9 font-semibold">{lvl}</span>
                <span className="flex-1 text-muted">{what}</span>
                <span className="font-mono text-[12px] text-faint">≥ {min}</span>
              </div>
            ))}
          </div>
          {fix && ratio < 7 && (
            <div className="rounded-xl border border-border bg-surface p-3 text-[13px]">
              <div className="mb-2 font-semibold">Closest passing text colours</div>
              {[["AA", fix.aa], ["AAA", fix.aaa]].map(([l, hex]) => hex && ratio < (l === "AA" ? 4.5 : 7) && (
                <button key={l as string} onClick={() => setFg(hex as string)} className="mr-2 inline-flex items-center gap-2 rounded-lg border border-border px-2.5 py-1 hover:border-accent">
                  <span className="h-4 w-4 rounded" style={{ background: hex as string }} />
                  <span className="font-mono text-[12px]">{hex as string}</span> <span className="text-faint">{l as string}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
