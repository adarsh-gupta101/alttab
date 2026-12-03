"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import { Printer } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, DownloadButton, Pane, Segmented, Select } from "@/components/ui/kit";

const SAMPLE = `# Release notes: v2.4

**Date:** 3 December 2026 · **Owner:** Platform team

## Highlights
- 514 browser tools, no sign-up
- New *Network* category with DNS, SSL and WHOIS lookups
- Faster JSON formatter (3× on 10 MB files)

## Breaking changes
| Area | Change | Action |
| --- | --- | --- |
| API | \`/v1/convert\` removed | Use \`/v2/convert\` |
| CLI | \`--legacy\` flag dropped | Remove from scripts |

> Tip: print with "Background graphics" enabled for coloured tables.

\`\`\`ts
export function hello(name: string) {
  return \`Hello, \${name}!\`;
}
\`\`\`

<div class="page-break"></div>

## Appendix
1. Rollout plan
2. Monitoring dashboards
`;

const THEMES = {
  github: `body{font:15px/1.6 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1f2328}h1,h2{border-bottom:1px solid #d1d9e0;padding-bottom:.3em}code{background:#f6f8fa;padding:.15em .35em;border-radius:5px;font:.88em ui-monospace,Menlo,Consolas,monospace}pre{background:#f6f8fa;padding:14px;border-radius:8px;overflow:auto}pre code{background:none;padding:0}table{border-collapse:collapse}th,td{border:1px solid #d1d9e0;padding:6px 12px}th{background:#f6f8fa}blockquote{color:#59636e;border-left:4px solid #d1d9e0;margin:0;padding:0 1em}a{color:#0969da}`,
  serif: `body{font:12pt/1.55 Georgia,'Times New Roman',serif;color:#111}h1,h2,h3{font-family:Georgia,serif}h1{font-size:24pt;text-align:center}code{font:.9em ui-monospace,Consolas,monospace;background:#f3f3f3;padding:0 .25em}pre{background:#f6f6f6;padding:12px;border:1px solid #ddd}table{border-collapse:collapse;margin:auto}th,td{border-top:1px solid #999;border-bottom:1px solid #999;padding:5px 10px}blockquote{font-style:italic;margin-left:2em;color:#444}`,
  modern: `body{font:14px/1.65 Inter,ui-sans-serif,system-ui,sans-serif;color:#0f172a}h1{color:#4f46e5;font-size:30px;letter-spacing:-.02em}h2{color:#4338ca;margin-top:1.6em}code{background:#eef2ff;color:#3730a3;padding:.15em .4em;border-radius:6px;font:.88em ui-monospace,Menlo,Consolas,monospace}pre{background:#0f172a;color:#e2e8f0;padding:16px;border-radius:12px}pre code{background:none;color:inherit}table{border-collapse:collapse;width:100%}th{background:#eef2ff;text-align:left}th,td{padding:8px 12px;border-bottom:1px solid #e2e8f0}blockquote{border-left:4px solid #6366f1;background:#f5f3ff;margin:0;padding:8px 16px;border-radius:0 8px 8px 0}`,
};

export default function MdPdf() {
  const [md, setMd] = usePref("mdpdf:text", SAMPLE);
  const [theme, setTheme] = useState<keyof typeof THEMES>("github");
  const [size, setSize] = useState("A4");
  const [margin, setMargin] = useState("18mm");
  const frame = useRef<HTMLIFrameElement>(null);
  const d = useDeferredValue(md);
  const doc = useMemo(() => {
    const body = DOMPurify.sanitize(marked.parse(d, { gfm: true, async: false }) as string);
    const title = /^#\s+(.+)$/m.exec(d)?.[1] ?? "document";
    return `<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/</g, "&lt;")}</title><style>@page{size:${size};margin:${margin}}html{background:#fff}body{max-width:780px;margin:24px auto;padding:0 8px}img{max-width:100%}h1,h2,h3{break-after:avoid}pre,table,blockquote,img{break-inside:avoid}.page-break{break-after:page}@media print{body{margin:0;max-width:none}}${THEMES[theme]}</style></head><body>${body}</body></html>`;
  }, [d, theme, size, margin]);
  const print = () => { const w = frame.current?.contentWindow; if (w) { w.focus(); w.print(); } };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={theme} onChange={setTheme} size="sm" options={[["github", "GitHub"], ["serif", "Paper (serif)"], ["modern", "Modern"]]} />
        <Select label="Page" value={size} onChange={setSize} options={[["A4", "A4"], ["Letter", "US Letter"], ["A5", "A5"], ["Legal", "Legal"], ["A4 landscape", "A4 landscape"]]} />
        <Select label="Margins" value={margin} onChange={setMargin} options={[["10mm", "Narrow"], ["18mm", "Normal"], ["25mm", "Wide"]]} />
        <div className="ml-auto flex gap-2">
          <DownloadButton data={doc} filename="document.html" type="text/html" label="HTML" />
          <Button variant="primary" onClick={print}><Printer className="h-4 w-4" /> Save as PDF</Button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Markdown"><CodeEditor value={md} onChange={setMd} lang="markdown" height="640px" /></Pane>
        <Pane title="Print preview"><iframe ref={frame} title="preview" srcDoc={doc} sandbox="allow-same-origin allow-modals" className="h-[640px] w-full bg-white" /></Pane>
      </div>
      <p className="text-xs text-faint">“Save as PDF” opens your browser&apos;s print dialog; choose “Save as PDF” as the destination. Text stays selectable and links stay clickable. Use <code>&lt;div class=&quot;page-break&quot;&gt;&lt;/div&gt;</code> to force a new page.</p>
    </div>
  );
}
