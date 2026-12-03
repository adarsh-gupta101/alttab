"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { checker, loadImageFromUrl, toBlob } from "@/lib/imageUtil";
import { makeZip } from "@/lib/zip";
import { usePref } from "@/lib/storage";
import { Button, downloadBlob, FileDrop, NumberInput, Pane, Select, Status, TextArea, Toggle } from "@/components/ui/kit";

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#6d5cff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`;

function svgSize(svg: string) {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const el = doc.documentElement;
  const vb = el.getAttribute("viewBox")?.split(/[\s,]+/).map(Number);
  const w = parseFloat(el.getAttribute("width") ?? "") || vb?.[2] || 300;
  const h = parseFloat(el.getAttribute("height") ?? "") || vb?.[3] || 150;
  return { w, h, error: doc.querySelector("parsererror") ? "Invalid SVG markup." : "" };
}

export default function SvgPng() {
  const [svg, setSvg] = usePref("svgpng:src", SAMPLE);
  const [mode, setMode] = useState<"scale" | "width">("width");
  const [scale, setScale] = useState(4);
  const [width, setWidth] = useState(512);
  const [bg, setBg] = useState("#ffffff");
  const [transparent, setTransparent] = useState(true);
  const [fmt, setFmt] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png");
  const [preview, setPreview] = useState("");
  const [err, setErr] = useState("");
  const base = svgSize(svg);
  const outW = Math.round(mode === "scale" ? base.w * scale : width);
  const outH = Math.round(outW * (base.h / base.w));

  async function render(w: number, h: number) {
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    const el = doc.documentElement;
    if (!el.getAttribute("viewBox")) el.setAttribute("viewBox", `0 0 ${base.w} ${base.h}`);
    el.setAttribute("width", String(w));
    el.setAttribute("height", String(h));
    const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(el));
    const img = await loadImageFromUrl(url);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    if (!transparent || fmt === "image/jpeg") {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return c;
  }

  useEffect(() => {
    let c = false;
    setErr(base.error);
    if (base.error) return;
    render(Math.min(outW, 800), Math.min(outH, Math.round(800 * (base.h / base.w))))
      .then((cv) => !c && setPreview(cv.toDataURL()))
      .catch((e) => !c && setErr(String(e.message ?? e)));
    return () => {
      c = true;
    };
  }, [svg, outW, outH, transparent, bg, fmt]); // eslint-disable-line react-hooks/exhaustive-deps

  const ext = fmt.split("/")[1].replace("jpeg", "jpg");
  async function download() {
    downloadBlob(await toBlob(await render(outW, outH), fmt, 0.92), `image-${outW}x${outH}.${ext}`);
  }
  async function pack() {
    const sizes = [16, 32, 48, 64, 128, 256, 512, 1024];
    const files = await Promise.all(sizes.map(async (s) => ({ name: `icon-${s}.${ext}`, data: new Uint8Array(await (await toBlob(await render(s, Math.round(s * (base.h / base.w))), fmt, 0.92)).arrayBuffer()) })));
    downloadBlob(await makeZip(files), "icons.zip");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <FileDrop onFiles={async (f) => setSvg(await f[0].text())} accept=".svg,image/svg+xml" className="!p-3"><p className="text-[12.5px]">Drop an .svg file</p></FileDrop>
        <Pane title="SVG"><TextArea value={svg} onChange={(e) => setSvg(e.target.value)} rows={10} className="break-all" /></Pane>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3">
          <Select value={mode} onChange={setMode} options={[["width", "Exact width"], ["scale", "Scale factor"]]} />
          {mode === "width" ? <NumberInput label="Width px" value={width} onChange={setWidth} min={1} max={8192} /> : <NumberInput label="Scale ×" value={scale} onChange={setScale} min={0.1} max={32} step={0.5} />}
          <Select value={fmt} onChange={setFmt} options={[["image/png", "PNG"], ["image/jpeg", "JPG"], ["image/webp", "WebP"]]} />
          <Toggle checked={transparent && fmt !== "image/jpeg"} onChange={setTransparent} label="Transparent" />
          {(!transparent || fmt === "image/jpeg") && <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-10" />}
        </div>
      </div>
      <div className="space-y-3">
        {err && <Status kind="error">{err}</Status>}
        <div className={`grid min-h-[300px] place-items-center rounded-2xl border border-border p-4 ${checker}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview && <img src={preview} alt="" className="max-h-[380px] max-w-full" />}
        </div>
        <p className="text-sm text-muted">Output: <b className="font-mono text-fg">{outW} × {outH}</b> px</p>
        <div className="flex gap-2">
          <Button variant="primary" onClick={download} disabled={!!err}><Download className="h-4 w-4" /> Download {ext.toUpperCase()}</Button>
          <Button onClick={pack} disabled={!!err}><Download className="h-4 w-4" /> All icon sizes (.zip)</Button>
        </div>
      </div>
    </div>
  );
}
