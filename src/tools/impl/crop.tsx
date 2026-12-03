"use client";

import { useEffect, useRef, useState } from "react";
import { Download, RotateCcw, RotateCw, FlipHorizontal, FlipVertical } from "lucide-react";
import { canvasOf, loadImageFile, toBlob } from "@/lib/imageUtil";
import { Button, downloadBlob, FileDrop, NumberInput, Segmented, Select } from "@/components/ui/kit";

const RATIOS: [string, number | null][] = [["Free", null], ["1:1", 1], ["4:3", 4 / 3], ["3:2", 3 / 2], ["16:9", 16 / 9], ["9:16", 9 / 16], ["4:5", 4 / 5], ["1.91:1", 1.91]];

export default function Crop() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState("image");
  const [ratio, setRatio] = useState<number | null>(null);
  const [rect, setRect] = useState({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const [rot, setRot] = useState(0);
  const [flip, setFlip] = useState({ h: false, v: false });
  const [fmt, setFmt] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png");
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: string; sx: number; sy: number; r: typeof rect } | null>(null);
  const [src, setSrc] = useState<{ canvas: HTMLCanvasElement; url: string } | null>(null);

  // pre-render rotated/flipped source
  useEffect(() => {
    if (!img) return;
    const sw = img.naturalWidth, sh = img.naturalHeight;
    const swap = rot % 180 !== 0;
    const { canvas, ctx } = canvasOf(swap ? sh : sw, swap ? sw : sh);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(flip.h ? -1 : 1, flip.v ? -1 : 1);
    ctx.drawImage(img, -sw / 2, -sh / 2);
    setSrc({ canvas, url: canvas.toDataURL() });
  }, [img, rot, flip]);

  useEffect(() => {
    if (!ratio || !src) return;
    const ar = ratio * (src.canvas.height / src.canvas.width);
    setRect((r) => {
      let w = r.w, h = w / ar;
      if (h > 1) { h = 1; w = h * ar; }
      return { x: Math.min(r.x, 1 - w), y: Math.min(r.y, 1 - h), w, h };
    });
  }, [ratio, src]);

  function onDown(e: React.PointerEvent, mode: string) {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, r: rect };
  }
  function onMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || !box.current || !src) return;
    const b = box.current.getBoundingClientRect();
    const dx = (e.clientX - d.sx) / b.width;
    const dy = (e.clientY - d.sy) / b.height;
    let { x, y, w, h } = d.r;
    if (d.mode === "move") { x = Math.min(1 - w, Math.max(0, x + dx)); y = Math.min(1 - h, Math.max(0, y + dy)); }
    else {
      if (d.mode.includes("e")) w = Math.min(1 - x, Math.max(0.02, w + dx));
      if (d.mode.includes("s")) h = Math.min(1 - y, Math.max(0.02, h + dy));
      if (d.mode.includes("w")) { const nx = Math.min(x + w - 0.02, Math.max(0, x + dx)); w += x - nx; x = nx; }
      if (d.mode.includes("n")) { const ny = Math.min(y + h - 0.02, Math.max(0, y + dy)); h += y - ny; y = ny; }
      if (ratio) { const ar = ratio * (src.canvas.height / src.canvas.width); h = w / ar; if (y + h > 1) { h = 1 - y; w = h * ar; } }
    }
    setRect({ x, y, w, h });
  }

  const px = src ? { x: Math.round(rect.x * src.canvas.width), y: Math.round(rect.y * src.canvas.height), w: Math.round(rect.w * src.canvas.width), h: Math.round(rect.h * src.canvas.height) } : null;

  async function download() {
    if (!src || !px) return;
    const { canvas, ctx } = canvasOf(px.w, px.h);
    if (fmt === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, px.w, px.h); }
    ctx.drawImage(src.canvas, px.x, px.y, px.w, px.h, 0, 0, px.w, px.h);
    downloadBlob(await toBlob(canvas, fmt, 0.92), `${name}-cropped.${fmt.split("/")[1].replace("jpeg", "jpg")}`);
  }

  if (!img)
    return <FileDrop onFiles={async (f) => { setImg((await loadImageFile(f[0])).img); setName(f[0].name.replace(/\.\w+$/, "")); }} accept="image/*" className="min-h-60"><p className="text-sm font-medium">Drop an image to crop</p></FileDrop>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={String(ratio)} onChange={(v) => setRatio(v === "null" ? null : Number(v))} options={RATIOS.map(([l, r]) => [String(r), l] as [string, string])} />
        <Button size="sm" onClick={() => setRot((rot + 270) % 360)}><RotateCcw className="h-3.5 w-3.5" /></Button>
        <Button size="sm" onClick={() => setRot((rot + 90) % 360)}><RotateCw className="h-3.5 w-3.5" /></Button>
        <Button size="sm" onClick={() => setFlip({ ...flip, h: !flip.h })}><FlipHorizontal className="h-3.5 w-3.5" /></Button>
        <Button size="sm" onClick={() => setFlip({ ...flip, v: !flip.v })}><FlipVertical className="h-3.5 w-3.5" /></Button>
        <Select value={fmt} onChange={setFmt} options={[["image/png", "PNG"], ["image/jpeg", "JPG"], ["image/webp", "WebP"]]} />
        <Button variant="primary" onClick={download}><Download className="h-4 w-4" /> Crop & download</Button>
        <Button size="sm" variant="ghost" onClick={() => setImg(null)}>New image</Button>
      </div>
      {px && (
        <div className="flex flex-wrap gap-2 text-[12px]">
          <NumberInput label="X" value={px.x} onChange={(v) => setRect({ ...rect, x: v / src!.canvas.width })} />
          <NumberInput label="Y" value={px.y} onChange={(v) => setRect({ ...rect, y: v / src!.canvas.height })} />
          <NumberInput label="W" value={px.w} onChange={(v) => setRect({ ...rect, w: Math.min(1 - rect.x, v / src!.canvas.width) })} />
          <NumberInput label="H" value={px.h} onChange={(v) => setRect({ ...rect, h: Math.min(1 - rect.y, v / src!.canvas.height) })} />
        </div>
      )}
      {src && (
        <div className="flex justify-center rounded-2xl border border-border bg-surface-2 p-4">
          <div ref={box} className="relative inline-block touch-none select-none" onPointerMove={onMove} onPointerUp={() => (drag.current = null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src.url} alt="" className="block max-h-[560px] max-w-full" draggable={false} />
            <div className="pointer-events-none absolute inset-0 bg-black/50" style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${rect.x * 100}% ${rect.y * 100}%,${rect.x * 100}% ${(rect.y + rect.h) * 100}%,${(rect.x + rect.w) * 100}% ${(rect.y + rect.h) * 100}%,${(rect.x + rect.w) * 100}% ${rect.y * 100}%,${rect.x * 100}% ${rect.y * 100}%)` }} />
            <div onPointerDown={(e) => onDown(e, "move")} className="absolute cursor-move border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.4)]" style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` }}>
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">{Array.from({ length: 9 }, (_, i) => <div key={i} className="border border-white/25" />)}</div>
              {["nw", "ne", "sw", "se", "n", "s", "e", "w"].map((h) => (
                <div key={h} onPointerDown={(e) => onDown(e, h)} className="absolute h-3.5 w-3.5 rounded-sm border border-black/30 bg-white" style={{ left: h.includes("w") ? -7 : h.includes("e") ? "calc(100% - 7px)" : "calc(50% - 7px)", top: h.includes("n") ? -7 : h.includes("s") ? "calc(100% - 7px)" : "calc(50% - 7px)", cursor: `${h}-resize` }} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
