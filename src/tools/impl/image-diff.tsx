"use client";

import { useEffect, useRef, useState } from "react";
import { canvasOf, checker, loadImageFile } from "@/lib/imageUtil";
import { FileDrop, Pane, Segmented, Status } from "@/components/ui/kit";

export default function ImageDiff() {
  const [a, setA] = useState<HTMLImageElement | null>(null);
  const [b, setB] = useState<HTMLImageElement | null>(null);
  const [mode, setMode] = useState<"diff" | "slider" | "fade">("diff");
  const [threshold, setThreshold] = useState(24);
  const [pos, setPos] = useState(50);
  const [stats, setStats] = useState<{ diff: number; total: number; w: number; h: number; sizeMismatch: boolean } | null>(null);
  const out = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!a || !b || !out.current) return;
    const w = Math.max(a.naturalWidth, b.naturalWidth);
    const h = Math.max(a.naturalHeight, b.naturalHeight);
    const ca = canvasOf(w, h);
    ca.ctx.drawImage(a, 0, 0);
    const cb = canvasOf(w, h);
    cb.ctx.drawImage(b, 0, 0);
    const da = ca.ctx.getImageData(0, 0, w, h).data;
    const db = cb.ctx.getImageData(0, 0, w, h).data;
    const c = out.current;
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(w, h);
    let diff = 0;
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) + Math.abs(da[i + 3] - db[i + 3]);
      if (d > threshold) {
        diff++;
        img.data[i] = 255;
        img.data[i + 1] = 0;
        img.data[i + 2] = 80;
        img.data[i + 3] = 255;
      } else {
        const g = (da[i] * 0.3 + da[i + 1] * 0.59 + da[i + 2] * 0.11) * 0.35 + 165;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = g;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    setStats({ diff, total: w * h, w, h, sizeMismatch: a.naturalWidth !== b.naturalWidth || a.naturalHeight !== b.naturalHeight });
  }, [a, b, threshold]);

  const pick = (set: (i: HTMLImageElement) => void) => async (f: File[]) => set((await loadImageFile(f[0])).img);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {[["Before / expected", a, setA], ["After / actual", b, setB]].map(([label, img, set]) => (
          <FileDrop key={label as string} onFiles={pick(set as (i: HTMLImageElement) => void)} accept="image/*" className="!p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {img ? <img src={(img as HTMLImageElement).src} alt="" className="max-h-32" /> : null}
            <p className="text-[13px] font-medium">{label as string}</p>
          </FileDrop>
        ))}
      </div>
      {a && b && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented value={mode} onChange={setMode} options={[["diff", "Highlight differences"], ["slider", "Slider"], ["fade", "Onion skin"]]} />
            {mode === "diff" && <label className="flex items-center gap-2 text-[12px] text-muted">Tolerance <input type="range" min={0} max={200} value={threshold} onChange={(e) => setThreshold(+e.target.value)} className="w-32 accent-[var(--accent)]" /> {threshold}</label>}
            {mode !== "diff" && <label className="flex items-center gap-2 text-[12px] text-muted">{mode === "slider" ? "Split" : "Opacity"} <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(+e.target.value)} className="w-48 accent-[var(--accent)]" /></label>}
          </div>
          {stats && (
            <Status kind={stats.diff === 0 ? "ok" : "error"}>
              {stats.diff === 0 ? "Images are pixel-identical (within tolerance)." : `${stats.diff.toLocaleString()} of ${stats.total.toLocaleString()} pixels differ (${((stats.diff / stats.total) * 100).toFixed(3)}%).`}
              {stats.sizeMismatch && ` Sizes differ: ${a.naturalWidth}×${a.naturalHeight} vs ${b.naturalWidth}×${b.naturalHeight}.`}
            </Status>
          )}
          <Pane title={mode === "diff" ? "Differences in red" : mode === "slider" ? "Before ◀ ▶ After" : "After over before"}>
            <div className={`grid place-items-center p-4 ${checker}`}>
              <canvas ref={out} className={mode === "diff" ? "max-h-[600px] max-w-full" : "hidden"} />
              {mode !== "diff" && (
                <div className="relative max-w-full" style={{ width: stats?.w, maxWidth: "100%" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.src} alt="before" className="block max-w-full" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.src} alt="after" className="absolute inset-0 block max-w-full" style={mode === "slider" ? { clipPath: `inset(0 0 0 ${pos}%)` } : { opacity: pos / 100 }} />
                  {mode === "slider" && <div className="absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${pos}%` }} />}
                </div>
              )}
            </div>
          </Pane>
        </>
      )}
    </div>
  );
}
