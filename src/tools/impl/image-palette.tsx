"use client";

import { useEffect, useRef, useState } from "react";
import { Pipette } from "lucide-react";
import { canvasOf, loadImageFile } from "@/lib/imageUtil";
import { Button, CopyButton, FileDrop, NumberInput, Pane } from "@/components/ui/kit";

const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** k-means++ on sampled pixels. */
function kmeans(px: number[][], k: number) {
  const dist = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const centers = [px[Math.floor(Math.random() * px.length)]];
  while (centers.length < k) {
    const d = px.map((p) => Math.min(...centers.map((c) => dist(p, c))));
    const sum = d.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    let i = 0;
    while (r > d[i] && i < d.length - 1) r -= d[i++];
    centers.push(px[i]);
  }
  let assign = new Array(px.length).fill(0);
  for (let iter = 0; iter < 12; iter++) {
    assign = px.map((p) => {
      let best = 0, bd = Infinity;
      centers.forEach((c, j) => { const dd = dist(p, c); if (dd < bd) { bd = dd; best = j; } });
      return best;
    });
    for (let j = 0; j < k; j++) {
      const members = px.filter((_, i) => assign[i] === j);
      if (members.length) centers[j] = [0, 1, 2].map((ch) => members.reduce((s, m) => s + m[ch], 0) / members.length);
    }
  }
  const counts = centers.map((_, j) => assign.filter((a) => a === j).length);
  return centers.map((c, j) => ({ hex: hex(c[0], c[1], c[2]), share: counts[j] / px.length })).sort((a, b) => b.share - a.share);
}

export default function ImagePalette() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [k, setK] = useState(6);
  const [palette, setPalette] = useState<{ hex: string; share: number }[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [hover, setHover] = useState("");
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!img || !cv.current) return;
    const max = 700;
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = cv.current;
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const { canvas, ctx } = canvasOf(120, Math.round(120 * (img.naturalHeight / img.naturalWidth)));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const px: number[][] = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) px.push([d[i], d[i + 1], d[i + 2]]);
    setPalette(kmeans(px, Math.min(k, px.length)));
  }, [img, k]);

  const at = (e: React.MouseEvent) => {
    const c = cv.current!;
    const r = c.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * c.width);
    const y = Math.floor(((e.clientY - r.top) / r.height) * c.height);
    const d = c.getContext("2d")!.getImageData(x, y, 1, 1).data;
    return hex(d[0], d[1], d[2]);
  };

  async function eyedrop() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ED = (window as any).EyeDropper;
    if (!ED) return;
    const r = await new ED().open();
    setPicked((p) => [r.sRGBHex, ...p].slice(0, 12));
  }

  const css = `:root {\n${palette.map((p, i) => `  --color-${i + 1}: ${p.hex};`).join("\n")}\n}`;
  return (
    <div className="space-y-4">
      <FileDrop onFiles={async (f) => setImg((await loadImageFile(f[0])).img)} accept="image/*" className="!p-4"><p className="text-sm font-medium">Drop an image to extract its colours</p></FileDrop>
      <div className="flex flex-wrap items-center gap-3">
        {img && <NumberInput label="Palette size" value={k} onChange={setK} min={2} max={16} />}
        {"EyeDropper" in (typeof window !== "undefined" ? window : {}) && <Button onClick={eyedrop}><Pipette className="h-4 w-4" /> Pick from anywhere on screen</Button>}
      </div>
      {img && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-surface-2 p-2">
            <canvas ref={cv} className="w-full cursor-crosshair rounded-lg" onMouseMove={(e) => setHover(at(e))} onMouseLeave={() => setHover("")} onClick={(e) => setPicked((p) => [at(e), ...p].slice(0, 12))} />
            {hover && <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-2 rounded-lg bg-black/70 px-2 py-1 font-mono text-[12px] text-white"><span className="h-4 w-4 rounded border border-white/40" style={{ background: hover }} />{hover}</div>}
          </div>
          <div className="space-y-4">
            <Pane title="Dominant colours" actions={<CopyButton text={css} label="Copy CSS" />}>
              <div className="flex h-16 overflow-hidden">{palette.map((p) => <div key={p.hex} style={{ background: p.hex, flex: Math.max(p.share, 0.04) }} />)}</div>
              <ul className="divide-y divide-border">{palette.map((p) => <li key={p.hex} className="flex items-center gap-3 px-3.5 py-1.5 text-[13px]"><span className="h-5 w-5 rounded border border-border" style={{ background: p.hex }} /><code className="font-mono">{p.hex}</code><span className="ml-auto text-faint">{(p.share * 100).toFixed(1)}%</span><CopyButton text={p.hex} label="" /></li>)}</ul>
            </Pane>
            {picked.length > 0 && (
              <Pane title="Picked (click the image)">
                <div className="flex flex-wrap gap-2 p-3">{picked.map((p, i) => <button key={i} onClick={() => navigator.clipboard.writeText(p)} className="flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 font-mono text-[12px]"><span className="h-4 w-4 rounded" style={{ background: p }} />{p}</button>)}</div>
              </Pane>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
