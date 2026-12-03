"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Button, CopyButton, downloadBlob, NumberInput, Pane, Segmented, Select, TextInput } from "@/components/ui/kit";

const PRESETS: [string, number, number][] = [["Open Graph", 1200, 630], ["Twitter header", 1500, 500], ["HD", 1920, 1080], ["Square", 800, 800], ["Story", 1080, 1920], ["Avatar", 256, 256], ["Banner", 728, 90], ["Thumbnail", 400, 300]];

export default function Placeholder() {
  const [w, setW] = useState(1200);
  const [h, setH] = useState(630);
  const [bg, setBg] = useState("#e2e8f0");
  const [fg, setFg] = useState("#64748b");
  const [text, setText] = useState("");
  const [font, setFont] = useState("ui-sans-serif, system-ui, sans-serif");
  const [fmt, setFmt] = useState<"png" | "jpeg" | "webp" | "svg">("png");
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = text || `${w} × ${h}`;

  const svg = useMemo(() => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${bg}"/><text x="50%" y="50%" fill="${fg}" font-family="${font.replace(/"/g, "'")}" font-size="${Math.max(10, Math.min(w, h) / 8)}" font-weight="600" text-anchor="middle" dominant-baseline="central">${label.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text></svg>`, [w, h, bg, fg, font, label]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.width = Math.max(1, Math.min(w, 8000));
    c.height = Math.max(1, Math.min(h, 8000));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.max(10, Math.min(w, h) / 8)}px ${font}`;
    ctx.fillText(label, c.width / 2, c.height / 2);
  }, [w, h, bg, fg, font, label]);

  function download() {
    if (fmt === "svg") return downloadBlob(svg, `placeholder-${w}x${h}.svg`, "image/svg+xml");
    canvas.current!.toBlob((b) => b && downloadBlob(b, `placeholder-${w}x${h}.${fmt === "jpeg" ? "jpg" : fmt}`), `image/${fmt}`, 0.92);
  }
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3 shadow-card">
        <NumberInput label="W" value={w} onChange={setW} min={1} max={8000} />
        <NumberInput label="H" value={h} onChange={setH} min={1} max={8000} />
        <label className="flex items-center gap-1.5 text-[12px] text-muted">Bg <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-10" /></label>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">Text <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="h-8 w-10" /></label>
        <TextInput value={text} onChange={(e) => setText(e.target.value)} placeholder={`${w} × ${h}`} className="w-44" />
        <Select value={font} onChange={setFont} options={[["ui-sans-serif, system-ui, sans-serif", "Sans"], ["ui-serif, Georgia, serif", "Serif"], ["ui-monospace, monospace", "Mono"]]} />
        <Segmented value={fmt} onChange={setFmt} options={[["png", "PNG"], ["jpeg", "JPG"], ["webp", "WebP"], ["svg", "SVG"]]} />
        <Button variant="primary" onClick={download} className="ml-auto"><Download className="h-4 w-4" /> Download</Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map(([n, pw, ph]) => (
          <button key={n} onClick={() => { setW(pw); setH(ph); }} className="rounded-full border border-border bg-surface px-3 py-1 text-[12.5px] hover:border-border-strong">{n} <span className="text-faint">{pw}×{ph}</span></button>
        ))}
      </div>
      <div className="grid place-items-center rounded-2xl border border-border bg-surface-2 p-6">
        <canvas ref={canvas} className="max-h-[420px] max-w-full rounded shadow-card" style={{ aspectRatio: `${w} / ${h}` }} />
      </div>
      <Pane title="Inline SVG data URI (no hosting needed)" actions={<CopyButton text={dataUri} />}>
        <p className="max-h-20 overflow-hidden p-3 font-mono text-[11.5px] break-all text-muted">{dataUri}</p>
      </Pane>
    </div>
  );
}
