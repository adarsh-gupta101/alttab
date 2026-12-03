"use client";

import { useMemo } from "react";
import { converter, differenceCiede2000, formatHex, formatHex8, formatHsl, formatRgb, parse, wcagContrast, type Color as C } from "culori";
import { usePref } from "@/lib/storage";
import { TAILWIND } from "@/lib/tailwindColors";
import { CopyButton, Pane, Status, TextInput } from "@/components/ui/kit";

const toOklch = converter("oklch");
const toOklab = converter("oklab");
const toLab = converter("lab");
const toLch = converter("lch");
const toHsv = converter("hsv");
const toHwb = converter("hwb");
const toRgb = converter("rgb");
const diff = differenceCiede2000();
const r = (n: number | undefined, d = 2) => (n === undefined || Number.isNaN(n) ? 0 : +n.toFixed(d));

const TW_PARSED = TAILWIND.map((t) => ({ ...t, c: parse(t.hex)! }));

export default function Color() {
  const [input, setInput] = usePref("color:input", "#6d5cff");
  const color = useMemo(() => parse(input.trim()) ?? parse("#" + input.trim().replace(/^#/, "")), [input]);

  const data = useMemo(() => {
    if (!color) return null;
    const rgb = toRgb(color);
    const ok = toOklch(color);
    const lab = toLab(color);
    const lch = toLch(color);
    const hsv = toHsv(color);
    const hwb = toHwb(color);
    const oklab = toOklab(color);
    const a = rgb.alpha ?? 1;
    const k = 1 - Math.max(rgb.r, rgb.g, rgb.b);
    const cmyk = k >= 1 ? [0, 0, 0, 100] : [(1 - rgb.r - k) / (1 - k), (1 - rgb.g - k) / (1 - k), (1 - rgb.b - k) / (1 - k), k].map((x) => Math.round(x * 100));
    const alphaPart = (s: string) => (a < 1 ? `${s} / ${r(a, 3)}` : s);
    const rows: [string, string][] = [
      ["HEX", a < 1 ? formatHex8(color) : formatHex(color)],
      ["RGB", formatRgb(color)],
      ["HSL", formatHsl(color)],
      ["HSV / HSB", `hsv(${r(hsv.h ?? 0, 1)} ${r((hsv.s ?? 0) * 100, 1)}% ${r((hsv.v ?? 0) * 100, 1)}%)`],
      ["HWB", `hwb(${alphaPart(`${r(hwb.h ?? 0, 1)} ${r((hwb.w ?? 0) * 100, 1)}% ${r((hwb.b ?? 0) * 100, 1)}%`)})`],
      ["OKLCH", `oklch(${alphaPart(`${r(ok.l * 100, 2)}% ${r(ok.c, 4)} ${r(ok.h ?? 0, 2)}`)})`],
      ["OKLab", `oklab(${alphaPart(`${r(oklab.l * 100, 2)}% ${r(oklab.a, 4)} ${r(oklab.b, 4)}`)})`],
      ["CIE Lab", `lab(${alphaPart(`${r(lab.l, 2)}% ${r(lab.a, 2)} ${r(lab.b, 2)}`)})`],
      ["CIE LCH", `lch(${alphaPart(`${r(lch.l, 2)}% ${r(lch.c, 2)} ${r(lch.h ?? 0, 2)}`)})`],
      ["CMYK", `cmyk(${cmyk.join("%, ")}%)`],
      ["Android ARGB", `0x${Math.round(a * 255).toString(16).padStart(2, "0").toUpperCase()}${formatHex(color).slice(1).toUpperCase()}`],
      ["Swift UIColor", `UIColor(red: ${r(rgb.r, 3)}, green: ${r(rgb.g, 3)}, blue: ${r(rgb.b, 3)}, alpha: ${r(a, 3)})`],
    ];
    const nearest = TW_PARSED.map((t) => ({ ...t, d: diff(color, t.c) })).sort((x, y) => x.d - y.d).slice(0, 5);
    const shades = [0.97, 0.93, 0.87, 0.78, 0.68, 0.58, 0.5, 0.42, 0.35, 0.28, 0.2].map((l, i) => ({
      name: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950][i],
      hex: formatHex({ ...ok, l, c: ok.c * (1 - Math.abs(l - 0.6) * 0.6) } as C),
    }));
    return { rows, nearest, shades, white: wcagContrast(color, "#ffffff"), black: wcagContrast(color, "#000000"), hex: formatHex(color) };
  }, [color]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-4">
        <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
          <div className="relative h-44 [background-image:repeating-conic-gradient(var(--surface-3)_0_25%,transparent_0_50%)] [background-size:16px_16px]">
            <div className="absolute inset-0 transition-colors" style={{ background: color ? formatRgb(color) : "transparent" }} />
            {data && (
              <div className="absolute right-3 bottom-3 flex gap-2 text-[12px] font-semibold">
                <span className="rounded-md bg-white px-2 py-1" style={{ color: data.hex }}>Aa {data.white.toFixed(2)}</span>
                <span className="rounded-md bg-black px-2 py-1" style={{ color: data.hex }}>Aa {data.black.toFixed(2)}</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 p-3">
            <input type="color" value={data?.hex ?? "#000000"} onChange={(e) => setInput(e.target.value)} className="h-9 w-12 cursor-pointer rounded-md border border-border bg-transparent" aria-label="Pick a colour" />
            <TextInput value={input} onChange={(e) => setInput(e.target.value)} className="flex-1 font-mono" placeholder="#6d5cff, rgb(…), hsl(…), oklch(…), rebeccapurple" />
          </div>
        </div>
        {!color && <Status kind="error">Not a colour CSS understands. Try #ff6600, rgb(255 102 0), hsl(24 100% 50%) or a name like tomato.</Status>}
        {data && (
          <>
            <Pane title="Nearest Tailwind colours">
              <ul className="divide-y divide-border">
                {data.nearest.map((t, i) => (
                  <li key={t.name} className="flex items-center gap-3 px-3.5 py-2 text-[13px]">
                    <span className="h-6 w-6 rounded-md border border-border" style={{ background: t.hex }} />
                    <code className="font-mono">{t.name}</code>
                    <span className="text-faint">{t.hex}</span>
                    {i === 0 && <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">closest</span>}
                    <span className="ml-auto text-[11px] text-faint">ΔE {t.d.toFixed(1)}</span>
                    <CopyButton text={t.name} label="" />
                  </li>
                ))}
              </ul>
            </Pane>
            <Pane title="Shades (OKLCH scale)">
              <div className="grid grid-cols-11">
                {data.shades.map((s) => (
                  <button key={s.name} onClick={() => setInput(s.hex)} title={`${s.name} · ${s.hex}`} className="group h-16 transition hover:scale-y-110" style={{ background: s.hex }}>
                    <span className="sr-only">{s.hex}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-11 text-center text-[10px] text-faint">
                {data.shades.map((s) => (
                  <span key={s.name} className="py-1">{s.name}</span>
                ))}
              </div>
            </Pane>
          </>
        )}
      </div>
      {data && (
        <Pane title="All formats">
          <table className="w-full text-[13px]">
            <tbody>
              {data.rows.map(([k, v]) => (
                <tr key={k} className="group border-b border-border last:border-0">
                  <td className="w-32 px-3.5 py-2.5 text-muted">{k}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[12.5px] break-all">{v}</td>
                  <td className="w-12 pr-1">
                    <CopyButton text={v} label="" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Pane>
      )}
    </div>
  );
}
