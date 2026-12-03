"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Download, Copy } from "lucide-react";
import type { ToolProps } from "..";
import { canvasOf, loadImageFile, toBlob } from "@/lib/imageUtil";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, downloadBlob, FileDrop, Select, Toggle } from "@/components/ui/kit";
import type { Lang } from "@/components/ui/Editor";

const BGS: [string, string][] = [
  ["Indigo", "linear-gradient(135deg,#6d5cff,#d946ef)"], ["Sunset", "linear-gradient(135deg,#f97316,#ec4899)"], ["Ocean", "linear-gradient(135deg,#06b6d4,#3b82f6)"], ["Mint", "linear-gradient(135deg,#34d399,#06b6d4)"],
  ["Peach", "linear-gradient(135deg,#fde68a,#fca5a5)"], ["Night", "linear-gradient(135deg,#0f172a,#334155)"], ["Candy", "linear-gradient(135deg,#f0abfc,#93c5fd)"], ["Plain light", "#e5e7eb"], ["Plain dark", "#111827"], ["None", "transparent"],
];

function gradientStops(css: string): [string, string] | null {
  const m = css.match(/#([0-9a-f]{6})[^#]*#([0-9a-f]{6})/i);
  return m ? [`#${m[1]}`, `#${m[2]}`] : null;
}

function Screenshot() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [bg, setBg] = useState(BGS[0][1]);
  const [pad, setPad] = useState(64);
  const [radius, setRadius] = useState(12);
  const [shadow, setShadow] = useState(true);
  const [chrome, setChrome] = useState<"mac" | "browser" | "none">("mac");
  const [scale, setScale] = useState(2);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!img || !canvas.current) return;
    const bar = chrome === "none" ? 0 : chrome === "browser" ? 40 : 32;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const W = iw + pad * 2, H = ih + bar + pad * 2;
    const c = canvas.current;
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, W, H);
    if (bg !== "transparent") {
      const stops = gradientStops(bg);
      if (stops) {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, stops[0]);
        g.addColorStop(1, stops[1]);
        ctx.fillStyle = g;
      } else ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.save();
    if (shadow) {
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 50;
      ctx.shadowOffsetY = 20;
    }
    ctx.beginPath();
    ctx.roundRect(pad, pad, iw, ih + bar, radius);
    ctx.fillStyle = chrome === "browser" ? "#f1f3f4" : "#1f2937";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, iw, ih + bar, radius);
    ctx.clip();
    if (bar) {
      ctx.fillStyle = chrome === "browser" ? "#e8eaed" : "#2d3748";
      ctx.fillRect(pad, pad, iw, bar);
      ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => {
        ctx.beginPath();
        ctx.arc(pad + 18 + i * 20, pad + bar / 2, 6, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
      });
      if (chrome === "browser") {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.roundRect(pad + 90, pad + 8, Math.max(60, iw - 120), bar - 16, 12);
        ctx.fill();
      }
    }
    ctx.drawImage(img, pad, pad + bar);
    ctx.restore();
  }, [img, bg, pad, radius, shadow, chrome]);

  async function exportPng(copy = false) {
    const c = canvas.current!;
    const { canvas: out, ctx } = canvasOf(c.width * (scale / 2), c.height * (scale / 2));
    ctx.drawImage(c, 0, 0, out.width, out.height);
    const blob = await toBlob(out);
    if (copy) await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    else downloadBlob(blob, "screenshot.png");
  }

  return (
    <div className="space-y-4">
      <FileDrop onFiles={async (f) => setImg((await loadImageFile(f[0])).img)} accept="image/*" className="!p-4"><p className="text-sm font-medium">Drop a screenshot (or paste one with Ctrl+V after clicking here)</p></FileDrop>
      {img && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1">{BGS.map(([n, v]) => <button key={n} title={n} onClick={() => setBg(v)} className={clsx("h-7 w-7 rounded-full border-2", bg === v ? "border-accent" : "border-border")} style={{ background: v === "transparent" ? "repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 0/8px 8px" : v }} />)}</div>
            <label className="flex items-center gap-2 text-[12px] text-muted">Padding <input type="range" min={0} max={200} value={pad} onChange={(e) => setPad(+e.target.value)} className="w-24 accent-[var(--accent)]" /></label>
            <label className="flex items-center gap-2 text-[12px] text-muted">Radius <input type="range" min={0} max={40} value={radius} onChange={(e) => setRadius(+e.target.value)} className="w-20 accent-[var(--accent)]" /></label>
            <Select value={chrome} onChange={setChrome} options={[["mac", "macOS window"], ["browser", "Browser"], ["none", "No frame"]]} />
            <Toggle checked={shadow} onChange={setShadow} label="Shadow" />
            <Select value={scale} onChange={setScale} options={[[1, "0.5×"], [2, "1×"], [4, "2×"]]} />
            <Button variant="primary" onClick={() => exportPng()}><Download className="h-4 w-4" /> PNG</Button>
            <Button onClick={() => exportPng(true)}><Copy className="h-4 w-4" /> Copy</Button>
          </div>
          <div className="flex justify-center overflow-auto rounded-2xl border border-border bg-surface-2 p-4"><canvas ref={canvas} className="max-h-[600px] max-w-full" /></div>
        </>
      )}
    </div>
  );
}

const CODE = `async function fetchUser(id: string) {
  const res = await fetch(\`/api/users/\${id}\`);
  if (!res.ok) throw new Error("Not found");
  return (await res.json()) as User;
}`;

function CodeImage() {
  const [code, setCode] = usePref("codeimg:code", CODE);
  const [lang, setLang] = useState<Lang>("typescript");
  const [bg, setBg] = useState(BGS[0][1]);
  const [dark, setDark] = useState(true);
  const [pad, setPad] = useState(48);
  const [title, setTitle] = useState("fetchUser.ts");
  const [lines, setLines] = useState(false);
  const [busy, setBusy] = useState(false);
  const node = useRef<HTMLDivElement>(null);

  async function render(copy = false) {
    if (!node.current) return;
    setBusy(true);
    try {
      const { toBlob: nodeToBlob } = await import("html-to-image");
      const blob = await nodeToBlob(node.current, { pixelRatio: 2, cacheBust: true });
      if (!blob) return;
      if (copy) await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      else downloadBlob(blob, `${title || "code"}.png`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={lang} onChange={setLang} options={[["typescript", "TypeScript"], ["javascript", "JavaScript"], ["jsx", "JSX/TSX"], ["python", "Python"], ["java", "Java"], ["go", "Go"], ["sql", "SQL"], ["json", "JSON"], ["yaml", "YAML"], ["html", "HTML"], ["css", "CSS"], ["markdown", "Markdown"], ["text", "Plain text"]]} />
        <div className="flex gap-1">{BGS.map(([n, v]) => <button key={n} title={n} onClick={() => setBg(v)} className={clsx("h-7 w-7 rounded-full border-2", bg === v ? "border-accent" : "border-border")} style={{ background: v === "transparent" ? "repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 0/8px 8px" : v }} />)}</div>
        <label className="flex items-center gap-2 text-[12px] text-muted">Padding <input type="range" min={16} max={128} value={pad} onChange={(e) => setPad(+e.target.value)} className="w-24 accent-[var(--accent)]" /></label>
        <Toggle checked={dark} onChange={setDark} label="Dark window" />
        <Toggle checked={lines} onChange={setLines} label="Line numbers" />
        <Button variant="primary" onClick={() => render()} disabled={busy}><Download className="h-4 w-4" /> PNG</Button>
        <Button onClick={() => render(true)} disabled={busy}><Copy className="h-4 w-4" /> Copy</Button>
      </div>
      <div className="flex justify-center overflow-auto rounded-2xl border border-border bg-surface-2 p-6">
        <div ref={node} style={{ background: bg, padding: pad }} className="inline-block min-w-[420px]">
          <div className={clsx("overflow-hidden rounded-xl shadow-[0_20px_60px_-10px_rgba(0,0,0,0.5)]", dark ? "dark bg-[#16171d]" : "bg-white")}>
            <div className={clsx("flex items-center gap-2 px-4 py-3", dark ? "bg-[#1c1d24]" : "bg-[#f3f4f6]")}>
              <span className="h-3 w-3 rounded-full bg-[#ff5f57]" /><span className="h-3 w-3 rounded-full bg-[#febc2e]" /><span className="h-3 w-3 rounded-full bg-[#28c840]" />
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={clsx("flex-1 bg-transparent text-center font-mono text-[12px] outline-none", dark ? "text-[#9ca3af]" : "text-[#6b7280]")} />
              <span className="w-12" />
            </div>
            <div className="px-2 pb-3 text-[14px] [&_.cm-content]:!py-1" style={{ color: "var(--fg)" }}>
              <CodeEditor value={code} onChange={setCode} lang={lang} minHeight="0" lineNumbers={lines} />
            </div>
          </div>
        </div>
      </div>
      <p className="text-xs text-faint">Edit the code directly in the window. The image is rendered in your browser.</p>
    </div>
  );
}

export default function Shot({ preset }: ToolProps) {
  return preset?.mode === "code" ? <CodeImage /> : <Screenshot />;
}
