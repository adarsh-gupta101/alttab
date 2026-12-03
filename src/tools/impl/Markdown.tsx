"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import { usePref } from "@/lib/storage";
import { CodeEditor, CopyButton, DownloadButton, Pane, Segmented } from "@/components/ui/kit";

const SAMPLE = `# Project title

A short description of what this project does and **why** it exists.

## Features

- Runs entirely in the browser
- GitHub-flavoured Markdown: tables, task lists, ~~strikethrough~~
- Live preview as you type

## Install

\`\`\`bash
npm install my-package
\`\`\`

## Usage

| Option   | Type      | Default |
| -------- | --------- | ------- |
| \`debug\`  | \`boolean\` | \`false\` |
| \`retries\`| \`number\`  | \`3\`     |

- [x] Write docs
- [ ] Ship v1

> Tip: press Ctrl/⌘ + K to search every tool.

[Learn more](https://example.com)
`;

export default function Markdown() {
  const [md, setMd] = usePref("input:markdown", SAMPLE);
  const [view, setView] = useState<"split" | "preview" | "html">("split");
  const deferred = useDeferredValue(md);

  const html = useMemo(() => DOMPurify.sanitize(marked.parse(deferred, { gfm: true, breaks: false, async: false }) as string), [deferred]);
  const words = md.trim() ? md.trim().split(/\s+/).length : 0;
  const fullHtml = `<!doctype html>\n<html><head><meta charset="utf-8"><title>Document</title></head>\n<body>\n${html}\n</body></html>\n`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={setView} options={[["split", "Split"], ["preview", "Preview"], ["html", "HTML"]]} />
        <span className="ml-auto text-xs text-faint">
          {words} words · {Math.max(1, Math.round(words / 230))} min read
        </span>
      </div>
      <div className={view === "split" ? "grid gap-4 lg:grid-cols-2" : ""}>
        {view === "split" && (
          <Pane title="Markdown" actions={<DownloadButton data={md} filename="README.md" label=".md" />} bodyClassName="h-[600px] overflow-auto">
            <CodeEditor value={md} onChange={setMd} lang="markdown" minHeight="600px" wrap />
          </Pane>
        )}
        {view === "html" ? (
          <Pane title="HTML" actions={<><CopyButton text={html} /><DownloadButton data={fullHtml} filename="document.html" type="text/html" label=".html" /></>} bodyClassName="h-[600px] overflow-auto">
            <CodeEditor value={html} readOnly lang="html" minHeight="600px" wrap />
          </Pane>
        ) : (
          <Pane title="Preview" actions={<CopyButton text={html} label="Copy HTML" />} bodyClassName="h-[600px] overflow-auto">
            <article className="prose-md px-6 py-4" dangerouslySetInnerHTML={{ __html: html }} />
          </Pane>
        )}
      </div>
    </div>
  );
}
