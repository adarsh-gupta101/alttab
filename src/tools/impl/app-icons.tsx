"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { checker, drawSquare, loadImageFile, toBlob } from "@/lib/imageUtil";
import { makeZip } from "@/lib/zip";
import { Button, downloadBlob, FileDrop, Pane, Toggle } from "@/components/ui/kit";

const IOS: [string, number][] = [["AppIcon-20@2x.png", 40], ["AppIcon-20@3x.png", 60], ["AppIcon-29@2x.png", 58], ["AppIcon-29@3x.png", 87], ["AppIcon-40@2x.png", 80], ["AppIcon-40@3x.png", 120], ["AppIcon-60@2x.png", 120], ["AppIcon-60@3x.png", 180], ["AppIcon-76.png", 76], ["AppIcon-76@2x.png", 152], ["AppIcon-83.5@2x.png", 167], ["AppIcon-1024.png", 1024]];
const ANDROID: [string, number][] = [["mipmap-mdpi/ic_launcher.png", 48], ["mipmap-hdpi/ic_launcher.png", 72], ["mipmap-xhdpi/ic_launcher.png", 96], ["mipmap-xxhdpi/ic_launcher.png", 144], ["mipmap-xxxhdpi/ic_launcher.png", 192], ["playstore-icon.png", 512]];
const WEB: [string, number][] = [["web/icon-192.png", 192], ["web/icon-512.png", 512], ["web/apple-touch-icon.png", 180], ["web/favicon-32.png", 32]];

export default function AppIcons() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [bg, setBg] = useState("#ffffff");
  const [padding, setPadding] = useState(0.12);
  const [rounded, setRounded] = useState(false);
  const [sets, setSets] = useState({ ios: true, android: true, web: true });
  const [busy, setBusy] = useState(false);

  async function generate() {
    if (!img) return;
    setBusy(true);
    const list: [string, number, boolean][] = [...(sets.ios ? IOS.map(([n, s]) => [`ios/${n}`, s, false] as [string, number, boolean]) : []), ...(sets.android ? ANDROID.map(([n, s]) => [`android/${n}`, s, true] as [string, number, boolean]) : []), ...(sets.web ? WEB.map(([n, s]) => [n, s, false] as [string, number, boolean]) : [])];
    const files = await Promise.all(list.map(async ([name, size, round]) => ({ name, data: new Uint8Array(await (await toBlob(drawSquare(img, img.naturalWidth, img.naturalHeight, size, { bg, padding, radius: rounded && round ? 0.22 : 0 }))).arrayBuffer()) })));
    const contents = { images: IOS.map(([n, s]) => ({ filename: n, size: `${n.includes("1024") ? 1024 : n.match(/-(\d+(?:\.\d+)?)/)![1]}x${n.includes("1024") ? 1024 : n.match(/-(\d+(?:\.\d+)?)/)![1]}`, scale: n.match(/@(\d)x/)?.[1] ? `${n.match(/@(\d)x/)![1]}x` : "1x", idiom: s === 1024 ? "ios-marketing" : n.includes("76") || n.includes("83.5") ? "ipad" : "iphone" })), info: { version: 1, author: "alttab" } };
    if (sets.ios) files.push({ name: "ios/Contents.json", data: new TextEncoder().encode(JSON.stringify(contents, null, 2)) });
    downloadBlob(await makeZip(files), "app-icons.zip");
    setBusy(false);
  }

  const preview = img ? drawSquare(img, img.naturalWidth, img.naturalHeight, 256, { bg, padding, radius: 0.22 }).toDataURL() : "";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <FileDrop onFiles={async (f) => setImg((await loadImageFile(f[0])).img)} accept="image/*"><p className="text-sm font-medium">Drop a square master icon (1024×1024 PNG or SVG)</p></FileDrop>
        <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <label className="flex items-center justify-between text-[12px] text-muted">Background (iOS icons can&apos;t be transparent) <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-10" /></label>
          <label className="block text-[12px] text-muted">Safe-area padding {Math.round(padding * 100)}%<input type="range" min={0} max={0.3} step={0.01} value={padding} onChange={(e) => setPadding(+e.target.value)} className="w-full accent-[var(--accent)]" /></label>
          <Toggle checked={rounded} onChange={setRounded} label="Round the Android legacy icons" />
          <div className="flex flex-wrap gap-4">
            <Toggle checked={sets.ios} onChange={(v) => setSets({ ...sets, ios: v })} label={`iOS (${IOS.length} + Contents.json)`} />
            <Toggle checked={sets.android} onChange={(v) => setSets({ ...sets, android: v })} label={`Android (${ANDROID.length})`} />
            <Toggle checked={sets.web} onChange={(v) => setSets({ ...sets, web: v })} label={`PWA / web (${WEB.length})`} />
          </div>
          <Button variant="primary" onClick={generate} disabled={!img || busy} className="w-full"><Download className="h-4 w-4" /> {busy ? "Generating…" : "Download all sizes (.zip)"}</Button>
        </div>
      </div>
      <Pane title="Preview">
        {img ? (
          <div className="space-y-6 p-6">
            <div className="flex items-end justify-center gap-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {[120, 76, 48].map((s) => <div key={s} className="text-center"><img src={preview} alt="" style={{ width: s, height: s }} className="rounded-[22%] shadow-lg" /><div className="mt-1 text-[11px] text-faint">{s}px</div></div>)}
            </div>
            <div className={`mx-auto grid w-fit grid-cols-4 gap-4 rounded-3xl p-5 ${checker}`} style={{ background: "linear-gradient(160deg,#1e3a8a,#7c3aed)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {Array.from({ length: 8 }, (_, i) => i === 5 ? <img key={i} src={preview} alt="" className="h-14 w-14 rounded-[22%] shadow" /> : <div key={i} className="h-14 w-14 rounded-[22%] bg-white/20" />)}
            </div>
          </div>
        ) : <p className="p-10 text-center text-sm text-muted">Upload an image to preview it on a home screen.</p>}
      </Pane>
    </div>
  );
}
