"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { buildIco, checker, drawSquare, loadImageFile, toBlob } from "@/lib/imageUtil";
import { makeZip } from "@/lib/zip";
import { Button, CopyButton, downloadBlob, FileDrop, Pane, Segmented, TextInput } from "@/components/ui/kit";

const SIZES = [16, 32, 48, 180, 192, 512];

export default function Favicon() {
  const [source, setSource] = useState<"image" | "text">("text");
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [text, setText] = useState("A");
  const [fg, setFg] = useState("#ffffff");
  const [bg, setBg] = useState("#6d5cff");
  const [radius, setRadius] = useState(0.22);
  const [padding, setPadding] = useState(0.1);
  const [appName, setAppName] = useState("My App");
  const [previews, setPreviews] = useState<{ size: number; url: string; blob: Blob }[]>([]);

  useEffect(() => {
    let c = false;
    (async () => {
      let src: CanvasImageSource;
      let sw: number, sh: number;
      if (source === "image") {
        if (!img) return setPreviews([]);
        src = img;
        sw = img.naturalWidth;
        sh = img.naturalHeight;
      } else {
        const big = document.createElement("canvas");
        big.width = big.height = 512;
        const ctx = big.getContext("2d")!;
        ctx.fillStyle = fg;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const isEmoji = /\p{Extended_Pictographic}/u.test(text);
        ctx.font = `${isEmoji ? 380 : text.length > 2 ? 220 : text.length > 1 ? 280 : 360}px ui-sans-serif, system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
        ctx.font = `700 ${ctx.font}`;
        ctx.fillText(text.slice(0, 3), 256, 280);
        src = big;
        sw = sh = 512;
      }
      const out = await Promise.all(SIZES.map(async (size) => {
        const canvas = drawSquare(src, sw, sh, size, { bg: source === "text" || bg !== "transparent" ? bg : undefined, radius: size === 180 ? 0 : radius, padding: source === "image" ? padding : 0 });
        const blob = await toBlob(canvas);
        return { size, blob, url: URL.createObjectURL(blob) };
      }));
      if (!c) setPreviews(out);
    })();
    return () => {
      c = true;
    };
  }, [source, img, text, fg, bg, radius, padding]);

  const manifest = JSON.stringify(
    { name: appName, short_name: appName.slice(0, 12), icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }], theme_color: bg === "transparent" ? "#ffffff" : bg, background_color: "#ffffff", display: "standalone", start_url: "/" },
    null,
    2,
  );
  const html = `<link rel="icon" href="/favicon.ico" sizes="48x48" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
<link rel="manifest" href="/site.webmanifest" />
<meta name="theme-color" content="${bg === "transparent" ? "#ffffff" : bg}" />`;

  async function download() {
    const by = (s: number) => previews.find((p) => p.size === s)!.blob;
    const ico = await buildIco([16, 32, 48].map((size) => ({ size, blob: by(size) })));
    const files = [
      { name: "favicon.ico", data: new Uint8Array(await ico.arrayBuffer()) },
      { name: "favicon-16x16.png", data: new Uint8Array(await by(16).arrayBuffer()) },
      { name: "favicon-32x32.png", data: new Uint8Array(await by(32).arrayBuffer()) },
      { name: "apple-touch-icon.png", data: new Uint8Array(await by(180).arrayBuffer()) },
      { name: "icon-192.png", data: new Uint8Array(await by(192).arrayBuffer()) },
      { name: "icon-512.png", data: new Uint8Array(await by(512).arrayBuffer()) },
      { name: "site.webmanifest", data: new TextEncoder().encode(manifest) },
      { name: "head-snippet.html", data: new TextEncoder().encode(html) },
    ];
    downloadBlob(await makeZip(files), "favicons.zip");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="space-y-3">
        <Segmented value={source} onChange={setSource} options={[["text", "Letter / emoji"], ["image", "Upload image"]]} />
        {source === "image" ? (
          <FileDrop onFiles={async (f) => setImg((await loadImageFile(f[0])).img)} accept="image/*">
            <p className="text-sm font-medium">Drop a square logo (SVG or PNG, 512px+)</p>
          </FileDrop>
        ) : (
          <TextInput value={text} onChange={(e) => setText(e.target.value)} placeholder="A, AT, 🚀" className="!h-12 w-full text-center text-xl" maxLength={4} />
        )}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface p-3 text-[12px] text-muted">
          {source === "text" && <label className="flex items-center justify-between">Text colour <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="h-7 w-10" /></label>}
          <label className="flex items-center justify-between">Background <input type="color" value={bg === "transparent" ? "#ffffff" : bg} onChange={(e) => setBg(e.target.value)} className="h-7 w-10" /></label>
          {source === "image" && <Button size="sm" variant="ghost" onClick={() => setBg("transparent")}>Transparent bg</Button>}
          <label className="col-span-2">Corner radius {Math.round(radius * 100)}%<input type="range" min={0} max={0.5} step={0.01} value={radius} onChange={(e) => setRadius(+e.target.value)} className="w-full accent-[var(--accent)]" /></label>
          {source === "image" && <label className="col-span-2">Padding {Math.round(padding * 100)}%<input type="range" min={0} max={0.3} step={0.01} value={padding} onChange={(e) => setPadding(+e.target.value)} className="w-full accent-[var(--accent)]" /></label>}
          <label className="col-span-2 flex items-center gap-2">App name <TextInput value={appName} onChange={(e) => setAppName(e.target.value)} className="flex-1" /></label>
        </div>
        <Button variant="primary" onClick={download} disabled={!previews.length} className="w-full"><Download className="h-4 w-4" /> Download all (.zip)</Button>
      </div>
      <div className="space-y-4">
        <Pane title="Generated icons">
          <div className={`flex flex-wrap items-end gap-5 p-5 ${checker}`}>
            {previews.map((p) => (
              <div key={p.size} className="text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`${p.size}px`} style={{ width: Math.min(p.size, 128), height: Math.min(p.size, 128), imageRendering: p.size < 64 ? "pixelated" : "auto" }} />
                <div className="mt-1 text-[11px] text-muted">{p.size}×{p.size}</div>
              </div>
            ))}
          </div>
        </Pane>
        <Pane title="Add to <head>" actions={<CopyButton text={html} />}><pre className="overflow-x-auto p-3.5 font-mono text-[12px]">{html}</pre></Pane>
        <Pane title="site.webmanifest" actions={<CopyButton text={manifest} />}><pre className="overflow-x-auto p-3.5 font-mono text-[12px]">{manifest}</pre></Pane>
      </div>
    </div>
  );
}
