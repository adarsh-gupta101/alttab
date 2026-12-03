"use client";

import { useMemo } from "react";
import { usePref } from "@/lib/storage";
import { Pane, Status, TextArea } from "@/components/ui/kit";

const SAMPLE = `<title>alttab: 500+ developer tools</title>
<meta name="description" content="Format, convert, encode and debug without uploading anything.">
<meta property="og:title" content="alttab: 500+ developer tools that run in your browser">
<meta property="og:description" content="No sign-up. No uploads. Works offline.">
<meta property="og:image" content="https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=1200&h=630&fit=crop">
<meta property="og:url" content="https://alttab.live/">
<meta property="og:site_name" content="alttab">
<meta name="twitter:card" content="summary_large_image">`;

function Img({ src, className }: { src?: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className={className} onError={(e) => ((e.target as HTMLImageElement).style.visibility = "hidden")} /> : <div className={`${className} grid place-items-center bg-[#e5e7eb] text-xs text-[#6b7280]`}>No image</div>;
}

export default function MetaPreview() {
  const [html, setHtml] = usePref("metaprev:html", SAMPLE);
  const m = useMemo(() => {
    const doc = new DOMParser().parseFromString(`<head>${html}</head>`, "text/html");
    const get = (sel: string) => doc.querySelector(sel)?.getAttribute("content") ?? undefined;
    const title = get('meta[property="og:title"]') ?? doc.querySelector("title")?.textContent ?? "";
    const desc = get('meta[property="og:description"]') ?? get('meta[name="description"]') ?? "";
    const url = get('meta[property="og:url"]') ?? "https://example.com";
    let host = url;
    try { host = new URL(url).hostname; } catch {}
    return {
      title, desc, url, host,
      image: get('meta[property="og:image"]') ?? get('meta[name="twitter:image"]'),
      site: get('meta[property="og:site_name"]') ?? host,
      card: get('meta[name="twitter:card"]') ?? "summary",
      twTitle: get('meta[name="twitter:title"]') ?? title,
      warnings: [
        !get('meta[property="og:title"]') && "Missing og:title (falls back to <title>).",
        !get('meta[property="og:description"]') && "Missing og:description.",
        !get('meta[property="og:image"]') && "Missing og:image. Most platforms show no picture.",
        title.length > 70 && "Title over ~70 characters gets cut off.",
        desc.length > 200 && "Description over ~200 characters gets cut off.",
        !get('meta[name="twitter:card"]') && "No twitter:card. X shows a small summary card.",
      ].filter(Boolean) as string[],
    };
  }, [html]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-3">
        <Pane title="Paste your <head> tags"><TextArea value={html} onChange={(e) => setHtml(e.target.value)} rows={14} className="break-all" /></Pane>
        {m.warnings.map((w) => <Status key={w} kind="info">{w}</Status>)}
      </div>
      <div className="space-y-5">
        <div>
          <div className="mb-1.5 text-[12px] font-semibold text-muted">X / Twitter</div>
          <div className="max-w-[500px] overflow-hidden rounded-2xl border border-[#cfd9de] bg-white text-[#0f1419]">
            {m.card === "summary_large_image" ? (
              <><Img src={m.image} className="aspect-[1.91/1] w-full object-cover" /><div className="px-3 py-2 text-[13px] text-[#536471]">{m.host}</div><div className="-mt-1 px-3 pb-2.5 text-[15px] leading-tight">{m.twTitle}</div></>
            ) : (
              <div className="flex"><Img src={m.image} className="h-[128px] w-[128px] shrink-0 object-cover" /><div className="p-3 text-[14px]"><div className="text-[#536471]">{m.host}</div><div className="font-medium">{m.twTitle}</div><div className="line-clamp-2 text-[#536471]">{m.desc}</div></div></div>
            )}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-[12px] font-semibold text-muted">LinkedIn</div>
          <div className="max-w-[520px] overflow-hidden rounded-lg border border-[#e0e0e0] bg-white text-[#000000e6] shadow-sm">
            <Img src={m.image} className="aspect-[1.91/1] w-full object-cover" />
            <div className="bg-[#eef3f8] px-3 py-2"><div className="line-clamp-2 text-[14px] font-semibold">{m.title}</div><div className="text-[12px] text-[#00000099]">{m.host}</div></div>
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-[12px] font-semibold text-muted">WhatsApp</div>
          <div className="max-w-[360px] rounded-lg bg-[#d9fdd3] p-1 text-[#111b21] shadow-sm">
            <div className="overflow-hidden rounded-md bg-[#d1f4cc]">
              <Img src={m.image} className="aspect-[1.91/1] w-full object-cover" />
              <div className="px-2.5 py-1.5"><div className="line-clamp-1 text-[13.5px] font-semibold">{m.title}</div><div className="line-clamp-2 text-[12.5px] text-[#667781]">{m.desc}</div><div className="text-[12px] text-[#667781]">{m.host}</div></div>
            </div>
            <div className="px-1.5 py-1 text-[13px] text-[#027eb5]">{m.url}</div>
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-[12px] font-semibold text-muted">Slack / Discord</div>
          <div className="max-w-[520px] border-l-4 border-[#e01e5a] pl-3 text-[14px]">
            <div className="font-semibold">{m.site}</div>
            <div className="font-semibold text-[#1264a3]">{m.title}</div>
            <div className="text-muted">{m.desc}</div>
            <Img src={m.image} className="mt-2 max-h-56 rounded-lg object-cover" />
          </div>
        </div>
      </div>
    </div>
  );
}
