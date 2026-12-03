"use client";

import { useEffect, useState } from "react";
import { canvasOf, loadImageFile } from "@/lib/imageUtil";
import { CopyButton, DownloadButton, FileDrop, NumberInput, Pane, Select, Toggle } from "@/components/ui/kit";

const RAMPS: Record<string, string> = { standard: "@%#*+=-:. ", detailed: "$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,\"^`'. ", blocks: "█▓▒░ ", simple: "#. ", binary: "10 " };

export default function AsciiArt() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [cols, setCols] = useState(100);
  const [ramp, setRamp] = useState("standard");
  const [invert, setInvert] = useState(false);
  const [color, setColor] = useState(false);
  const [contrast, setContrast] = useState(1.2);
  const [out, setOut] = useState<{ text: string; html: string }>({ text: "", html: "" });

  useEffect(() => {
    if (!img) return;
    const chars = RAMPS[ramp];
    const w = Math.max(10, Math.min(cols, 300));
    const h = Math.round((w * img.naturalHeight) / img.naturalWidth / 2);
    const { canvas, ctx } = canvasOf(w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    let text = "";
    let html = "";
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const a = d[i + 3] / 255;
        let lum = ((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255) * a + (1 - a);
        lum = Math.min(1, Math.max(0, (lum - 0.5) * contrast + 0.5));
        if (invert) lum = 1 - lum;
        const ch = chars[Math.min(chars.length - 1, Math.floor(lum * chars.length))];
        text += ch;
        if (color) html += `<span style="color:rgb(${d[i]},${d[i + 1]},${d[i + 2]})">${ch === " " ? "&nbsp;" : ch.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!)}</span>`;
      }
      text += "\n";
      if (color) html += "\n";
    }
    void canvas;
    setOut({ text, html });
  }, [img, cols, ramp, invert, color, contrast]);

  return (
    <div className="space-y-4">
      <FileDrop onFiles={async (f) => setImg((await loadImageFile(f[0])).img)} accept="image/*" className="!p-5"><p className="text-sm font-medium">Drop an image to convert to ASCII art</p></FileDrop>
      {img && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <NumberInput label="Width (characters)" value={cols} onChange={setCols} min={10} max={300} />
            <Select label="Characters" value={ramp} onChange={setRamp} options={Object.keys(RAMPS).map((k) => [k, k] as [string, string])} />
            <label className="flex items-center gap-2 text-[12px] text-muted">Contrast <input type="range" min={0.5} max={3} step={0.1} value={contrast} onChange={(e) => setContrast(+e.target.value)} className="accent-[var(--accent)]" /></label>
            <Toggle checked={invert} onChange={setInvert} label="Invert (for dark backgrounds)" />
            <Toggle checked={color} onChange={setColor} label="Colour" />
          </div>
          <Pane title={`${cols} × ${out.text.split("\n").length - 1}`} actions={<><CopyButton text={out.text} /><DownloadButton data={out.text} filename="ascii-art.txt" /></>} bodyClassName="overflow-auto">
            <pre className={`p-4 font-mono leading-[1.05] ${invert ? "bg-[#0f1115] text-[#e5e7eb]" : "bg-white text-black"}`} style={{ fontSize: Math.max(4, Math.min(12, 1100 / cols)) }} {...(color ? { dangerouslySetInnerHTML: { __html: out.html } } : { children: out.text })} />
          </Pane>
        </>
      )}
    </div>
  );
}
