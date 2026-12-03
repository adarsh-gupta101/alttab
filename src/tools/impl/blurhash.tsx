"use client";

import { useEffect, useMemo, useState } from "react";
import { canvasOf, loadImageFile } from "@/lib/imageUtil";
import { CopyButton, FileDrop, NumberInput, Pane, Status, TextInput } from "@/components/ui/kit";

export default function Blurhash() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [cx, setCx] = useState(4);
  const [cy, setCy] = useState(3);
  const [hash, setHash] = useState("LEHV6nWB2yk8pyo0adR*.7kCMdnj");
  const [decoded, setDecoded] = useState("");
  const [lqip, setLqip] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!img) return;
    (async () => {
      const { encode } = await import("blurhash");
      const w = 64;
      const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
      const { canvas, ctx } = canvasOf(w, h);
      ctx.drawImage(img, 0, 0, w, h);
      setHash(encode(ctx.getImageData(0, 0, w, h).data, w, h, cx, cy));
      const t = canvasOf(16, Math.max(1, Math.round((16 * img.naturalHeight) / img.naturalWidth)));
      t.ctx.drawImage(img, 0, 0, t.canvas.width, t.canvas.height);
      setLqip(t.canvas.toDataURL("image/webp", 0.5));
      void canvas;
    })();
  }, [img, cx, cy]);

  useEffect(() => {
    (async () => {
      setErr("");
      try {
        const { decode, isBlurhashValid } = await import("blurhash");
        const v = isBlurhashValid(hash);
        if (!v.result) throw new Error(v.errorReason);
        const ratio = img ? img.naturalHeight / img.naturalWidth : 0.66;
        const w = 64, h = Math.round(64 * ratio);
        const px = decode(hash, w, h);
        const { canvas, ctx } = canvasOf(w, h);
        ctx.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
        setDecoded(canvas.toDataURL());
      } catch (e) {
        setErr((e as Error).message);
        setDecoded("");
      }
    })();
  }, [hash, img]);

  const avg = useMemo(() => {
    const n = hash.length >= 6 ? (() => { const C = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~"; let v = 0; for (const c of hash.slice(2, 6)) v = v * 83 + C.indexOf(c); return v; })() : 0;
    return `#${n.toString(16).padStart(6, "0")}`;
  }, [hash]);

  const snippet = `<div style="background-image:url(${lqip ? "data:…" : ""});background-size:cover;background-color:${avg}">\n  <img src="photo.jpg" loading="lazy" alt="" />\n</div>\n\n// React: <Blurhash hash="${hash}" width={400} height={300} />`;

  return (
    <div className="space-y-4">
      <FileDrop onFiles={async (f) => setImg((await loadImageFile(f[0])).img)} accept="image/*" className="!p-4"><p className="text-sm font-medium">Drop an image to generate its BlurHash and LQIP placeholder</p></FileDrop>
      <div className="flex flex-wrap items-center gap-3">
        <NumberInput label="X components" value={cx} onChange={setCx} min={1} max={9} />
        <NumberInput label="Y components" value={cy} onChange={setCy} min={1} max={9} />
        <label className="flex min-w-0 flex-[1_1_100%] items-center gap-2 text-[12px] text-muted sm:flex-1">BlurHash <TextInput value={hash} onChange={(e) => setHash(e.target.value)} className="flex-1 font-mono" /><CopyButton text={hash} label="" /></label>
      </div>
      {err && <Status kind="error">{err}</Status>}
      <div className="grid gap-4 md:grid-cols-3">
        <Pane title="Original">{/* eslint-disable-next-line @next/next/no-img-element */}{img ? <img src={img.src} alt="" className="aspect-[4/3] w-full object-cover" /> : <div className="grid aspect-[4/3] place-items-center text-sm text-faint">No image</div>}</Pane>
        <Pane title="BlurHash decoded">{/* eslint-disable-next-line @next/next/no-img-element */}{decoded && <img src={decoded} alt="" className="aspect-[4/3] w-full object-cover" />}</Pane>
        <Pane title={`LQIP (${lqip.length} bytes)`} actions={lqip && <CopyButton text={lqip} label="Copy data URI" />}>{/* eslint-disable-next-line @next/next/no-img-element */}{lqip ? <img src={lqip} alt="" className="aspect-[4/3] w-full object-cover blur-md" /> : <div className="grid aspect-[4/3] place-items-center text-sm text-faint">Upload an image</div>}</Pane>
      </div>
      <Pane title="Usage" actions={<CopyButton text={snippet} />}><pre className="overflow-x-auto p-3.5 font-mono text-[12px]">{snippet}</pre></Pane>
      <p className="text-xs text-faint">BlurHash stores a blurry version in ~20–30 characters (store it in your database). LQIP is a tiny inline image. Average colour: <span className="inline-block h-3 w-3 rounded align-middle" style={{ background: avg }} /> <code className="font-mono">{avg}</code></p>
    </div>
  );
}
