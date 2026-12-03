"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { canvasOf, checker, loadImageFile, toBlob } from "@/lib/imageUtil";
import { Button, downloadBlob, FileDrop, Pane, Status } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
let segmenter: Promise<any> | null = null;

export default function BgRemove() {
  const [src, setSrc] = useState<{ img: HTMLImageElement; name: string } | null>(null);
  const [out, setOut] = useState<{ url: string; blob: Blob } | null>(null);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const [bg, setBg] = useState<"transparent" | string>("transparent");

  async function run(file: File) {
    setErr("");
    setOut(null);
    const { img, url } = await loadImageFile(file);
    setSrc({ img, name: file.name.replace(/\.\w+$/, "") });
    try {
      setStatus("Loading the AI model (about 40 MB, downloaded once and cached)…");
      segmenter ??= import("@huggingface/transformers").then(async (t: any) => {
        t.env.allowLocalModels = false;
        return t.pipeline("background-removal", "Xenova/modnet", { dtype: "fp32" });
      });
      const seg = await segmenter;
      setStatus("Removing the background on your device…");
      const result = await seg(url);
      const mask = Array.isArray(result) ? result[0] : result;
      // result is a RawImage with alpha applied (RGBA)
      const canvas = mask.toCanvas ? mask.toCanvas() : null;
      let blob: Blob;
      if (canvas) blob = await (canvas.convertToBlob ? canvas.convertToBlob({ type: "image/png" }) : toBlob(canvas));
      else {
        const { canvas: c, ctx } = canvasOf(mask.width, mask.height);
        ctx.putImageData(new ImageData(new Uint8ClampedArray(mask.data), mask.width, mask.height), 0, 0);
        blob = await toBlob(c);
      }
      setOut({ blob, url: URL.createObjectURL(blob) });
      setStatus("");
    } catch (e) {
      segmenter = null;
      setStatus("");
      setErr(`The model couldn't run: ${(e as Error).message}. It needs a recent browser with WebAssembly and a connection the first time it downloads.`);
    }
  }

  async function download() {
    if (!out || !src) return;
    if (bg === "transparent") return downloadBlob(out.blob, `${src.name}-no-bg.png`);
    const { img } = await loadImageFile(out.blob);
    const { canvas, ctx } = canvasOf(img.naturalWidth, img.naturalHeight);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    downloadBlob(await toBlob(canvas, "image/jpeg", 0.92), `${src.name}-bg.jpg`);
  }

  return (
    <div className="space-y-4">
      <FileDrop onFiles={(f) => run(f[0])} accept="image/*"><p className="text-sm font-medium">Drop a photo to remove its background</p><p className="text-xs text-muted">Runs on-device with an open AI model (MODNet). Your photo is never uploaded. Works best on portraits and people.</p></FileDrop>
      {status && <Status kind="info">{status}</Status>}
      {err && <Status kind="error">{err}</Status>}
      {src && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Pane title="Original"><div className="grid h-[420px] place-items-center p-3">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={src.img.src} alt="" className="max-h-full max-w-full" /></div></Pane>
          <Pane title="Result" actions={out && (
            <>
              {["transparent", "#ffffff", "#000000", "#6d5cff", "#22c55e"].map((c) => <button key={c} onClick={() => setBg(c)} className={`h-6 w-6 rounded-full border-2 ${bg === c ? "border-accent" : "border-border"}`} style={{ background: c === "transparent" ? "repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 0/8px 8px" : c }} />)}
              <Button size="sm" variant="primary" onClick={download}><Download className="h-3.5 w-3.5" /> Download</Button>
            </>
          )}>
            <div className={`grid h-[420px] place-items-center p-3 ${bg === "transparent" ? checker : ""}`} style={bg !== "transparent" ? { background: bg } : undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {out ? <img src={out.url} alt="" className="max-h-full max-w-full" /> : <span className="animate-pulse text-sm text-muted">{status ? "Working…" : ""}</span>}
            </div>
          </Pane>
        </div>
      )}
    </div>
  );
}
