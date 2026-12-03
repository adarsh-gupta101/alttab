"use client";

import { useEffect, useRef, useState } from "react";
import { makeZip } from "@/lib/zip";
import { Download, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { Button, downloadBlob, FileDrop, formatBytes, NumberInput, Select, Status, Toggle, Toolbar } from "@/components/ui/kit";

type Fmt = "image/webp" | "image/jpeg" | "image/png" | "image/avif";
const EXT: Record<Fmt, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif" };

interface Item {
  id: string;
  file: File;
  srcUrl: string;
  w: number;
  h: number;
  out?: { blob: Blob; url: string; w: number; h: number };
  error?: string;
}

async function canEncode(type: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  const blob: Blob | null = await new Promise((res) => c.toBlob(res, type));
  return !!blob && blob.type === type;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("This browser can't decode that image."));
    img.src = url;
  });
}

export default function ImageConvert({ preset }: ToolProps) {
  const [fmt, setFmt] = useState<Fmt>((preset?.to as Fmt) ?? "image/webp");
  const [quality, setQuality] = useState(80);
  const [resize, setResize] = useState(!!preset?.resize);
  const [maxW, setMaxW] = useState(1600);
  const [maxH, setMaxH] = useState(1600);
  const [items, setItems] = useState<Item[]>([]);
  const [supported, setSupported] = useState<Record<string, boolean>>({});
  const run = useRef(0);

  useEffect(() => {
    (async () => {
      const s: Record<string, boolean> = {};
      for (const f of Object.keys(EXT)) s[f] = await canEncode(f);
      setSupported(s);
    })();
  }, []);

  async function add(files: File[]) {
    const next: Item[] = [];
    for (const file of files.filter((f) => f.type.startsWith("image/") || /\.(heic|avif|webp|png|jpe?g|gif|bmp|svg)$/i.test(f.name))) {
      const srcUrl = URL.createObjectURL(file);
      try {
        const img = await loadImage(srcUrl);
        next.push({ id: crypto.randomUUID(), file, srcUrl, w: img.naturalWidth, h: img.naturalHeight });
      } catch (e) {
        next.push({ id: crypto.randomUUID(), file, srcUrl, w: 0, h: 0, error: (e as Error).message });
      }
    }
    setItems((cur) => [...cur, ...next]);
  }

  // (Re)encode everything whenever settings or the list change.
  useEffect(() => {
    const token = ++run.current;
    (async () => {
      for (const it of items) {
        if (it.error || token !== run.current) continue;
        const img = await loadImage(it.srcUrl);
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (resize) {
          const s = Math.min(1, (maxW || w) / w, (maxH || h) / h);
          w = Math.round(w * s);
          h = Math.round(h * s);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d")!;
        if (fmt === "image/jpeg") {
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, w, h);
        let blob: Blob | null = null;
        if (fmt === "image/avif" && !supported[fmt]) {
          // No native AVIF encoder (canvas.toBlob silently falls back to PNG): use libavif compiled to WebAssembly.
          try {
            const { default: encodeAvif } = await import("@jsquash/avif/encode");
            const buf = await encodeAvif(ctx.getImageData(0, 0, w, h), { quality, speed: 6 } as never);
            blob = new Blob([buf], { type: "image/avif" });
          } catch {
            blob = null;
          }
        } else {
          blob = await new Promise((res) => canvas.toBlob(res, fmt, quality / 100));
          if (blob && blob.type !== fmt) blob = null; // browser fell back to another format
        }
        if (token !== run.current) return;
        setItems((cur) =>
          cur.map((x) => {
            if (x.id !== it.id) return x;
            if (x.out) URL.revokeObjectURL(x.out.url);
            return blob ? { ...x, out: { blob, url: URL.createObjectURL(blob), w, h } } : { ...x, error: `This browser can't encode ${EXT[fmt].toUpperCase()}.` };
          }),
        );
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fmt, quality, resize, maxW, maxH, items.length]);

  const name = (it: Item) => it.file.name.replace(/\.[^.]+$/, "") + "." + EXT[fmt];
  const totalIn = items.reduce((n, i) => n + i.file.size, 0);
  const totalOut = items.reduce((n, i) => n + (i.out?.blob.size ?? 0), 0);

  async function downloadAll() {
    const done = items.filter((i) => i.out);
    if (done.length === 1) return downloadBlob(done[0].out!.blob, name(done[0]));
    const files = await Promise.all(done.map(async (i) => ({ name: name(i), data: new Uint8Array(await i.out!.blob.arrayBuffer()) })));
    const zip = await makeZip(files);
    downloadBlob(zip, "images.zip");
  }

  return (
    <div>
      <Toolbar>
        <Select
          label="Convert to"
          value={fmt}
          onChange={setFmt}
          options={(Object.keys(EXT) as Fmt[]).map((f) => [f, EXT[f].toUpperCase() + (supported[f] === false && f !== "image/avif" ? " (unsupported here)" : "")] as [Fmt, string])}
        />
        {fmt !== "image/png" && (
          <label className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-muted">Quality</span>
            <input type="range" min={10} max={100} value={quality} onChange={(e) => setQuality(+e.target.value)} className="w-32 accent-[var(--accent)]" />
            <span className="w-8 text-[13px] tabular-nums">{quality}</span>
          </label>
        )}
        <Toggle checked={resize} onChange={setResize} label="Resize" />
        {resize && (
          <>
            <NumberInput label="Max W" value={maxW} onChange={setMaxW} min={1} />
            <NumberInput label="Max H" value={maxH} onChange={setMaxH} min={1} />
          </>
        )}
        {items.length > 0 && (
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setItems([])}>
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </Button>
            <Button size="sm" variant="primary" onClick={downloadAll}>
              <Download className="h-3.5 w-3.5" /> Download {items.length > 1 ? "all (.zip)" : ""}
            </Button>
          </div>
        )}
      </Toolbar>
      {supported[fmt] === false && fmt !== "image/avif" && <Status kind="error">Your browser can&apos;t encode {EXT[fmt].toUpperCase()} natively. Try Chrome, Edge or Firefox.</Status>}
      {supported[fmt] === false && fmt === "image/avif" && <Status kind="info">AVIF is encoded with a WebAssembly build of libavif on your device. Large images can take a few seconds each.</Status>}
      <FileDrop onFiles={add} accept="image/*" multiple className="mt-3">
        <p className="text-sm font-medium">Drop images here or click to choose</p>
        <p className="text-xs text-muted">PNG, JPG, WebP, AVIF, GIF, SVG · batch supported · processed on your device</p>
      </FileDrop>
      {items.length > 0 && (
        <>
          <p className="mt-5 mb-2 text-sm text-muted">
            {items.length} image{items.length > 1 ? "s" : ""} · {formatBytes(totalIn)} → <span className="font-semibold text-fg">{formatBytes(totalOut)}</span>
            {totalOut > 0 && <span className={totalOut < totalIn ? "text-ok" : "text-bad"}> ({totalOut < totalIn ? "−" : "+"}{Math.abs(Math.round((1 - totalOut / totalIn) * 100))}%)</span>}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((it) => {
              const saved = it.out ? 1 - it.out.blob.size / it.file.size : 0;
              return (
                <div key={it.id} className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
                  <div className="grid h-40 place-items-center bg-surface-2 [background-image:repeating-conic-gradient(var(--surface-3)_0_25%,transparent_0_50%)] [background-size:14px_14px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={it.out?.url ?? it.srcUrl} alt={it.file.name} className="max-h-full max-w-full object-contain" />
                  </div>
                  <div className="space-y-1 p-3 text-[12.5px]">
                    <p className="truncate font-medium">{it.file.name}</p>
                    {it.error ? (
                      <p className="text-bad">{it.error}</p>
                    ) : (
                      <p className="text-muted">
                        {it.w}×{it.h} · {formatBytes(it.file.size)} → {it.out ? <span className="font-semibold text-fg">{formatBytes(it.out.blob.size)}</span> : "…"}
                        {it.out && <span className={saved > 0 ? "text-ok" : "text-bad"}> {saved > 0 ? "−" : "+"}{Math.abs(Math.round(saved * 100))}%</span>}
                        {it.out && (it.out.w !== it.w || it.out.h !== it.h) && <> · {it.out.w}×{it.out.h}</>}
                      </p>
                    )}
                    <div className="flex justify-between pt-1">
                      <Button size="sm" variant="ghost" onClick={() => setItems((c) => c.filter((x) => x.id !== it.id))}>Remove</Button>
                      <Button size="sm" disabled={!it.out} onClick={() => downloadBlob(it.out!.blob, name(it))}>
                        <Download className="h-3.5 w-3.5" /> {EXT[fmt].toUpperCase()}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
