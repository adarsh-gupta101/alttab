"use client";

import { useState } from "react";
import clsx from "clsx";
import { RotateCw } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Button, Status, TextInput, Toggle } from "@/components/ui/kit";

const DEVICES: [string, number, number, string][] = [
  ["iPhone SE", 375, 667, "phone"], ["iPhone 15", 393, 852, "phone"], ["Pixel 8", 412, 915, "phone"], ["Galaxy S24", 360, 780, "phone"], ["iPad Mini", 744, 1133, "tablet"], ["iPad Air", 820, 1180, "tablet"],
  ["iPad Pro 12.9", 1024, 1366, "tablet"], ["Laptop", 1280, 800, "desktop"], ["Desktop HD", 1440, 900, "desktop"], ["Full HD", 1920, 1080, "desktop"],
];

export default function Responsive() {
  const [url, setUrl] = usePref("resp:url", "https://example.com");
  const [loaded, setLoaded] = useState(url);
  const [picked, setPicked] = useState(["iPhone 15", "iPad Air", "Laptop"]);
  const [landscape, setLandscape] = useState(false);
  const [scale, setScale] = useState(0.5);
  const [key, setKey] = useState(0);
  const devs = DEVICES.filter((d) => picked.includes(d[0]));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <TextInput value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && setLoaded(url)} className="!h-[34px] min-w-[260px] flex-1 font-mono" />
        <Button variant="primary" onClick={() => setLoaded(url)}>Load</Button>
        <Button onClick={() => setKey(key + 1)}><RotateCw className="h-4 w-4" /> Reload all</Button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {DEVICES.map(([n]) => <button key={n} onClick={() => setPicked(picked.includes(n) ? picked.filter((x) => x !== n) : [...picked, n])} className={clsx("rounded-full border px-2.5 py-0.5 text-[12px]", picked.includes(n) ? "border-accent bg-accent-soft" : "border-border text-faint")}>{n}</button>)}
        <span className="ml-auto flex items-center gap-3">
          <Toggle checked={landscape} onChange={setLandscape} label="Landscape" />
          <label className="flex items-center gap-2 text-[12px] text-muted">Zoom <input type="range" min={0.25} max={1} step={0.05} value={scale} onChange={(e) => setScale(+e.target.value)} className="accent-[var(--accent)]" /> {Math.round(scale * 100)}%</label>
        </span>
      </div>
      <Status kind="info">Many sites (Google, GitHub, banks…) forbid being shown inside an iframe with X-Frame-Options or CSP frame-ancestors, so they will appear blank. Your own sites and localhost dev servers usually work.</Status>
      <div className="flex flex-wrap items-start gap-6 overflow-x-auto pb-4">
        {devs.map(([n, w0, h0]) => {
          const w = landscape ? h0 : w0;
          const h = landscape ? w0 : h0;
          return (
            <div key={n} className="shrink-0">
              <div className="mb-1.5 text-[12px] text-muted"><b className="text-fg">{n}</b> · {w}×{h}</div>
              <div className="overflow-hidden rounded-[18px] border-[6px] border-[#1e1e24] bg-white shadow-xl" style={{ width: w * scale + 12, height: h * scale + 12 }}>
                <iframe key={key + loaded} src={loaded} title={n} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" style={{ width: w, height: h, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0 }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
