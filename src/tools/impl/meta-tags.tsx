"use client";

import { useMemo } from "react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Select, TextArea, TextInput } from "@/components/ui/kit";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export default function MetaTags({ preset }: ToolProps) {
  const og = preset?.mode === "og";
  const [title, setTitle] = usePref("meta:title", "alttab: 500+ developer tools that run in your browser");
  const [desc, setDesc] = usePref("meta:desc", "Format, convert, encode and debug without uploading anything. No sign-up, works offline.");
  const [url, setUrl] = usePref("meta:url", "https://alttab.live/");
  const [image, setImage] = usePref("meta:image", "https://alttab.live/og.png");
  const [site, setSite] = usePref("meta:site", "alttab");
  const [twitter, setTwitter] = usePref("meta:twitter", "@alttab");
  const [type, setType] = usePref("meta:type", "website");
  const [robots, setRobots] = usePref("meta:robots", "index, follow");
  const [theme, setTheme] = usePref("meta:theme", "#6d5cff");
  const [locale, setLocale] = usePref("meta:locale", "en_US");
  const [keywords, setKeywords] = usePref("meta:keywords", "");
  const [author, setAuthor] = usePref("meta:author", "");

  const html = useMemo(() => {
    const L: string[] = [];
    if (!og) {
      L.push(`<meta charset="utf-8" />`, `<meta name="viewport" content="width=device-width, initial-scale=1" />`, `<title>${esc(title)}</title>`, `<meta name="description" content="${esc(desc)}" />`);
      if (url) L.push(`<link rel="canonical" href="${esc(url)}" />`);
      L.push(`<meta name="robots" content="${robots}" />`);
      if (keywords) L.push(`<meta name="keywords" content="${esc(keywords)}" />`);
      if (author) L.push(`<meta name="author" content="${esc(author)}" />`);
      if (theme) L.push(`<meta name="theme-color" content="${theme}" />`);
      L.push(`<link rel="icon" href="/favicon.ico" sizes="any" />`, `<link rel="apple-touch-icon" href="/apple-touch-icon.png" />`, "");
    }
    L.push("<!-- Open Graph -->", `<meta property="og:type" content="${type}" />`, `<meta property="og:title" content="${esc(title)}" />`, `<meta property="og:description" content="${esc(desc)}" />`);
    if (url) L.push(`<meta property="og:url" content="${esc(url)}" />`);
    if (image) L.push(`<meta property="og:image" content="${esc(image)}" />`, `<meta property="og:image:width" content="1200" />`, `<meta property="og:image:height" content="630" />`, `<meta property="og:image:alt" content="${esc(title)}" />`);
    if (site) L.push(`<meta property="og:site_name" content="${esc(site)}" />`);
    L.push(`<meta property="og:locale" content="${locale}" />`, "", "<!-- Twitter / X -->", `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}" />`, `<meta name="twitter:title" content="${esc(title)}" />`, `<meta name="twitter:description" content="${esc(desc)}" />`);
    if (image) L.push(`<meta name="twitter:image" content="${esc(image)}" />`);
    if (twitter) L.push(`<meta name="twitter:site" content="${esc(twitter)}" />`);
    return L.join("\n");
  }, [og, title, desc, url, image, site, twitter, type, robots, theme, locale, keywords, author]);

  const host = (() => { try { return new URL(url).hostname; } catch { return url; } })();
  const tLen = title.length;
  const dLen = desc.length;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <label className="block"><span className="mb-1 flex justify-between text-[12px] text-muted"><span>Title</span><span className={tLen > 60 ? "text-warn" : ""}>{tLen}/60</span></span><TextInput value={title} onChange={(e) => setTitle(e.target.value)} className="w-full" /></label>
        <label className="block"><span className="mb-1 flex justify-between text-[12px] text-muted"><span>Description</span><span className={dLen > 160 ? "text-warn" : ""}>{dLen}/160</span></span><TextArea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} className="rounded-lg border border-border bg-surface font-sans" /></label>
        <div className="grid grid-cols-2 gap-2">
          <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Canonical URL" />
          <TextInput value={image} onChange={(e) => setImage(e.target.value)} placeholder="Image URL (1200×630)" />
          <TextInput value={site} onChange={(e) => setSite(e.target.value)} placeholder="Site name" />
          <TextInput value={twitter} onChange={(e) => setTwitter(e.target.value)} placeholder="@twitter handle" />
          {!og && <TextInput value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" />}
          {!og && <TextInput value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Keywords (optional)" />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Select label="og:type" value={type} onChange={setType} options={["website", "article", "product", "profile", "video.other"].map((x) => [x, x] as [string, string])} />
          <Select label="Locale" value={locale} onChange={setLocale} options={["en_US", "en_GB", "en_IN", "de_DE", "fr_FR", "es_ES", "pt_BR", "ja_JP"].map((x) => [x, x] as [string, string])} />
          {!og && <Select label="Robots" value={robots} onChange={setRobots} options={["index, follow", "noindex, follow", "index, nofollow", "noindex, nofollow"].map((x) => [x, x] as [string, string])} />}
          {!og && <label className="flex items-center gap-2 text-[12px] text-muted">Theme <input type="color" value={theme} onChange={(e) => setTheme(e.target.value)} className="h-8 w-10 rounded border border-border" /></label>}
        </div>
      </div>
      <div className="space-y-3">
        <Pane title="HTML for <head>" actions={<CopyButton text={html} />}>
          <pre className="max-h-80 overflow-auto p-3.5 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap">{html}</pre>
        </Pane>
        <Pane title="Google result preview">
          <div className="p-4">
            <div className="text-[12px] text-[#4d5156] dark:text-[#bdc1c6]">{host}</div>
            <div className="mt-0.5 truncate text-[19px] text-[#1a0dab] dark:text-[#8ab4f8]">{title.length > 60 ? title.slice(0, 58) + "…" : title}</div>
            <div className="mt-0.5 line-clamp-2 text-[13.5px] text-[#4d5156] dark:text-[#bdc1c6]">{desc.length > 160 ? desc.slice(0, 157) + "…" : desc}</div>
          </div>
        </Pane>
        <Pane title="Social card preview">
          <div className="m-4 overflow-hidden rounded-xl border border-border">
            <div className="grid aspect-[1.91/1] place-items-center bg-surface-3 text-xs text-faint">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {image ? <img src={image} alt="" className="h-full w-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} /> : "No image"}
            </div>
            <div className="border-t border-border bg-surface-2 p-3">
              <div className="text-[11px] text-faint uppercase">{host}</div>
              <div className="truncate text-[14px] font-semibold">{title}</div>
              <div className="line-clamp-1 text-[12.5px] text-muted">{desc}</div>
            </div>
          </div>
        </Pane>
      </div>
    </div>
  );
}
