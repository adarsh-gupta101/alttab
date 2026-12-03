"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { canvasOf, checker, loadImageFile } from "@/lib/imageUtil";
import { Button, CopyButton, downloadBlob, FileDrop, formatBytes, NumberInput, Pane, Select, Status } from "@/components/ui/kit";

const PRESETS: Record<string, Record<string, number | string>> = {
  logo: { numberofcolors: 8, ltres: 1, qtres: 1, pathomit: 8, blurradius: 0, roundcoords: 1 },
  detailed: { numberofcolors: 24, ltres: 0.5, qtres: 0.5, pathomit: 4, blurradius: 0, roundcoords: 1 },
  posterized: { numberofcolors: 6, ltres: 1, qtres: 1, pathomit: 16, blurradius: 2, blurdelta: 20, roundcoords: 1 },
  bw: { numberofcolors: 2, colorsampling: 0, ltres: 1, qtres: 1, pathomit: 8, roundcoords: 1 },
  sharp: { numberofcolors: 16, ltres: 0.01, qtres: 1, pathomit: 4, rightangleenhance: 1 },
};

export default function Trace() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [preset, setPreset] = useState("logo");
  const [colors, setColors] = useState(8);
  const [maxSize, setMaxSize] = useState(600);
  const [svg, setSvg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!img) return;
    let c = false;
    setBusy(true);
    setErr("");
    const t = setTimeout(async () => {
      try {
        const ImageTracer = (await import("imagetracerjs")).default;
        const s = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
        const { canvas, ctx } = canvasOf(img.naturalWidth * s, img.naturalHeight * s);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const out = ImageTracer.imagedataToSVG(data, { ...PRESETS[preset], numberofcolors: colors, viewbox: true });
        if (!c) setSvg(out);
      } catch (e) {
        if (!c) setErr(String((e as Error).message ?? e));
      } finally {
        if (!c) setBusy(false);
      }
    }, 50);
    return () => {
      c = true;
      clearTimeout(t);
    };
  }, [img, preset, colors, maxSize]);

  return (
    <div className="space-y-4">
      <FileDrop onFiles={async (f) => setImg((await loadImageFile(f[0])).img)} accept="image/png,image/jpeg,image/webp,image/gif"><p className="text-sm font-medium">Drop a PNG or JPG to trace into vector paths</p><p className="text-xs text-muted">Works best on logos, icons and flat illustrations.</p></FileDrop>
      {img && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Select label="Style" value={preset} onChange={(p) => { setPreset(p); setColors(Number(PRESETS[p].numberofcolors)); }} options={[["logo", "Logo / icon"], ["detailed", "Detailed"], ["posterized", "Posterized"], ["bw", "Black & white"], ["sharp", "Sharp corners"]]} />
            <NumberInput label="Colours" value={colors} onChange={setColors} min={2} max={64} />
            <NumberInput label="Max size px" value={maxSize} onChange={setMaxSize} min={50} max={2000} />
            {busy && <span className="text-sm text-muted">Tracing…</span>}
            {svg && <span className="ml-auto text-sm text-muted">{formatBytes(svg.length)}</span>}
          </div>
          {err && <Status kind="error">{err}</Status>}
          <div className="grid gap-4 lg:grid-cols-2">
            <Pane title="Original"><div className={`grid h-[380px] place-items-center p-3 ${checker}`}><img src={img.src} alt="" className="max-h-full max-w-full" /></div></Pane>
            <Pane title="Vector (SVG)" actions={svg && <><CopyButton text={svg} /><Button size="sm" variant="ghost" onClick={() => downloadBlob(svg, "traced.svg", "image/svg+xml")}><Download className="h-3.5 w-3.5" /> SVG</Button></>}>
              <div className={`grid h-[380px] place-items-center p-3 ${checker} [&>div>svg]:max-h-[360px] [&>div>svg]:max-w-full`}>{svg && <div dangerouslySetInnerHTML={{ __html: svg }} />}</div>
            </Pane>
          </div>
          <p className="text-xs text-faint">Tracing runs in your browser with ImageTracer. Run the result through the SVG Optimizer to shrink it further.</p>
        </>
      )}
    </div>
  );
}
