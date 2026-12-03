"use client";

import { useDeferredValue, useMemo, useState } from "react";
import DOMPurify from "dompurify";
import { checker } from "@/lib/imageUtil";
import { usePref } from "@/lib/storage";
import { CodeEditor, CopyButton, DownloadButton, FileDrop, formatBytes, Pane, Segmented, Status } from "@/components/ui/kit";

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="240" height="240">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6d5cff"/>
      <stop offset="1" stop-color="#ec4899"/>
    </linearGradient>
  </defs>
  <rect x="10" y="10" width="100" height="100" rx="26" fill="url(#g)"/>
  <path d="M40 60h32M60 44l16 16-16 16" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <circle cx="92" cy="28" r="6" fill="#fde047"/>
</svg>`;

export default function SvgEditor() {
  const [svg, setSvg] = usePref("svgedit:src", SAMPLE);
  const [bg, setBg] = useState<"checker" | "white" | "dark">("checker");
  const [zoom, setZoom] = useState(1);
  const d = useDeferredValue(svg);
  const res = useMemo(() => {
    const doc = new DOMParser().parseFromString(d, "image/svg+xml");
    const err = doc.querySelector("parsererror")?.textContent?.split("\n")[0];
    if (err) return { error: err };
    const el = doc.documentElement;
    const clean = DOMPurify.sanitize(d, { USE_PROFILES: { svg: true, svgFilters: true } });
    const count = el.querySelectorAll("*").length;
    return { clean, info: [["viewBox", el.getAttribute("viewBox") ?? "(none)"], ["Size", `${el.getAttribute("width") ?? "auto"} × ${el.getAttribute("height") ?? "auto"}`], ["Elements", String(count)], ["Paths", String(el.querySelectorAll("path").length)], ["File size", formatBytes(new TextEncoder().encode(d).length)]] };
  }, [d]);
  return (
    <div className="space-y-3">
      <FileDrop onFiles={async (f) => setSvg(await f[0].text())} accept=".svg,image/svg+xml" className="!p-3"><p className="text-[12.5px]">Drop an .svg file, or edit the code below</p></FileDrop>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="SVG source" actions={<><CopyButton text={svg} /><DownloadButton data={svg} filename="image.svg" type="image/svg+xml" /></>} bodyClassName="h-[540px] overflow-auto">
          <CodeEditor value={svg} onChange={setSvg} lang="xml" minHeight="540px" wrap />
        </Pane>
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Segmented size="sm" value={bg} onChange={setBg} options={[["checker", "Transparent"], ["white", "Light"], ["dark", "Dark"]]} />
            <label className="ml-auto flex items-center gap-2 text-[12px] text-muted">Zoom <input type="range" min={0.25} max={4} step={0.25} value={zoom} onChange={(e) => setZoom(+e.target.value)} className="accent-[var(--accent)]" /> {zoom}×</label>
          </div>
          <div className={`grid h-[420px] place-items-center overflow-auto rounded-2xl border border-border ${bg === "checker" ? checker : bg === "white" ? "bg-white" : "bg-[#0f1115]"}`}>
            {res.error ? <Status kind="error">{res.error}</Status> : <div style={{ transform: `scale(${zoom})` }} className="[&>svg]:max-h-[380px] [&>svg]:max-w-[90%]" dangerouslySetInnerHTML={{ __html: res.clean! }} />}
          </div>
          {res.info && <div className="flex flex-wrap gap-2 text-[12px]">{res.info.map(([k, v]) => <span key={k} className="rounded-md border border-border bg-surface px-2 py-1"><span className="text-muted">{k}:</span> <b className="font-mono">{v}</b></span>)}</div>}
        </div>
      </div>
    </div>
  );
}
