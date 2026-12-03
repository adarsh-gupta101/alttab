"use client";

import { useCallback, useState } from "react";
import { NumberInput, Segmented, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `# alttab

Intro paragraph.

## Getting started
### Install
### Run locally
## Features
### JSON & YAML tools
### Network tools (DNS, SSL)
## FAQ
### Is my data uploaded?
### Why "alttab"?
## Contributing

\`\`\`md
## This heading is inside a code block and is ignored
\`\`\`
`;

/** GitHub-compatible heading slugs, de-duplicated with -1, -2… */
export function slugger() {
  const seen = new Map<string, number>();
  return (text: string) => {
    const base = text.toLowerCase().trim().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
}

export default function MdToc() {
  const [min, setMin] = useState(2);
  const [max, setMax] = useState(3);
  const [style, setStyle] = useState<"-" | "*" | "1.">("-");
  const [insert, setInsert] = useState(false);
  const [links, setLinks] = useState(true);
  const run = useCallback((input: string) => {
    const slug = slugger();
    const lines = input.split(/\r?\n/);
    const heads: { level: number; text: string; slug: string }[] = [];
    let fence: string | null = null;
    for (const l of lines) {
      const f = /^\s*(`{3,}|~{3,})/.exec(l);
      if (f) { fence = fence === null ? f[1][0] : fence === f[1][0] ? null : fence; continue; }
      if (fence) continue;
      const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(l);
      if (m) heads.push({ level: m[1].length, text: m[2].replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[`*_]/g, ""), slug: slug(m[2].replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[`*_]/g, "")) });
    }
    const counters: number[] = [];
    const toc = heads.filter((h) => h.level >= min && h.level <= max).map((h) => {
      const depth = h.level - min;
      counters[depth] = (counters[depth] ?? 0) + 1;
      counters.length = depth + 1;
      const bullet = style === "1." ? `${counters[depth]}.` : style;
      return `${" ".repeat(depth * (style === "1." ? 3 : 2))}${bullet} ${links ? `[${h.text}](#${h.slug})` : h.text}`;
    }).join("\n");
    if (!insert) return { output: toc, note: { kind: "info", text: `${heads.length} headings found` } } as const;
    const block = `<!-- toc -->\n${toc}\n<!-- tocstop -->`;
    const out = /<!-- toc -->[\s\S]*?<!-- tocstop -->/.test(input) ? input.replace(/<!-- toc -->[\s\S]*?<!-- tocstop -->/, block) : input.replace(/^(# .+\r?\n(?:\r?\n?[^#\n].*\r?\n)*)/m, `$1\n${block}\n\n`);
    return { output: out, note: { kind: "ok", text: "TOC inserted between <!-- toc --> markers; re-run to update it." } } as const;
  }, [min, max, style, insert, links]);
  return (
    <Transform id="md-toc" sample={SAMPLE} run={run} inputLang="markdown" outputLang="markdown" downloadName="README.md"
      options={<>
        <NumberInput label="From H" value={min} onChange={(v) => setMin(Math.min(6, Math.max(1, v)))} min={1} max={6} />
        <NumberInput label="To H" value={max} onChange={(v) => setMax(Math.min(6, Math.max(1, v)))} min={1} max={6} />
        <Segmented value={style} onChange={setStyle} size="sm" options={[["-", "- list"], ["*", "* list"], ["1.", "1. numbered"]]} />
        <Toggle checked={links} onChange={setLinks} label="Links" />
        <Toggle checked={insert} onChange={setInsert} label="Insert into document" />
      </>} />
  );
}
