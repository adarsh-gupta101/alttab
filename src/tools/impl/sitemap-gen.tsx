"use client";

import { useCallback, useState } from "react";
import { Select, TextInput, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `https://example.com/
https://example.com/pricing
https://example.com/blog
https://example.com/blog/hello-world
/docs/getting-started
/docs/api`;

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&apos;").replace(/"/g, "&quot;");

export default function SitemapGen() {
  const [base, setBase] = useState("https://example.com");
  const [freq, setFreq] = useState("weekly");
  const [lastmod, setLastmod] = useState(true);
  const [priority, setPriority] = useState(true);
  const run = useCallback(
    (input: string) => {
      const today = new Date().toISOString().slice(0, 10);
      const urls = Array.from(new Set(input.split(/\s+/).filter(Boolean).map((u) => {
        try {
          return new URL(u, base.endsWith("/") ? base : base + "/").href;
        } catch {
          throw new Error(`“${u}” is not a valid URL or path.`);
        }
      })));
      const entries = urls.map((u) => {
        const depth = new URL(u).pathname.split("/").filter(Boolean).length;
        const pr = depth === 0 ? "1.0" : depth === 1 ? "0.8" : depth === 2 ? "0.6" : "0.5";
        return `  <url>\n    <loc>${xmlEsc(u)}</loc>${lastmod ? `\n    <lastmod>${today}</lastmod>` : ""}${freq !== "none" ? `\n    <changefreq>${freq}</changefreq>` : ""}${priority ? `\n    <priority>${pr}</priority>` : ""}\n  </url>`;
      });
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
      return { output: xml, note: { kind: urls.length > 50000 ? ("error" as const) : ("ok" as const), text: urls.length > 50000 ? "A single sitemap may contain at most 50,000 URLs. Split it and use a sitemap index." : `${urls.length} URLs · add “Sitemap: ${base.replace(/\/$/, "")}/sitemap.xml” to robots.txt` } };
    },
    [base, freq, lastmod, priority],
  );
  return (
    <Transform
      id="sitemap"
      sample={SAMPLE}
      run={run}
      outputLang="xml"
      inputTitle="URLs or paths (one per line)"
      outputTitle="sitemap.xml"
      downloadName="sitemap.xml"
      options={
        <>
          <label className="flex items-center gap-2"><span className="text-[12px] text-muted">Base URL</span><TextInput value={base} onChange={(e) => setBase(e.target.value)} className="w-52" /></label>
          <Select label="changefreq" value={freq} onChange={setFreq} options={["none", "always", "hourly", "daily", "weekly", "monthly", "yearly", "never"].map((f) => [f, f] as [string, string])} />
          <Toggle checked={lastmod} onChange={setLastmod} label="lastmod (today)" />
          <Toggle checked={priority} onChange={setPriority} label="priority by depth" />
        </>
      }
    />
  );
}
