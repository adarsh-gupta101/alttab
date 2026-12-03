"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { renderMermaid, isDark } from "@/lib/mermaid";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, CopyButton, DownloadButton, Pane, Status } from "@/components/ui/kit";

const EXAMPLES: Record<string, string> = {
  Flowchart: `flowchart LR
  A[User opens tool] --> B{Needs network?}
  B -- No --> C[Runs fully in browser]
  B -- Yes --> D[Edge function]
  D --> E[(Cache)]
  C --> F([Result])
  E --> F`,
  Sequence: `sequenceDiagram
  autonumber
  participant B as Browser
  participant E as Edge
  participant D as DNS
  B->>E: GET /api/dns?name=example.com
  E->>D: DoH query (A, AAAA)
  D-->>E: answers
  E-->>B: 200 JSON
  Note over B,E: cached for 60s`,
  Class: `classDiagram
  class Tool { +slug: string +name: string +run() }
  class Category { +id: string +hue: number }
  Category "1" --> "*" Tool : contains
  Tool <|-- NetworkTool
  class NetworkTool { +endpoint: string }`,
  State: `stateDiagram-v2
  [*] --> Idle
  Idle --> Loading: input
  Loading --> Done: ok
  Loading --> Error: fail
  Error --> Idle: retry
  Done --> [*]`,
  ER: `erDiagram
  USER ||--o{ ORDER : places
  ORDER ||--|{ LINE_ITEM : contains
  PRODUCT ||--o{ LINE_ITEM : "ordered in"
  USER { int id PK string email }
  ORDER { int id PK int user_id FK date created }`,
  Gantt: `gantt
  title Launch plan
  dateFormat YYYY-MM-DD
  section Build
  Tools batch 1 :done, 2026-11-01, 10d
  Tools batch 2 :active, 2026-11-11, 14d
  section Ship
  Beta :2026-11-25, 7d
  Launch :milestone, 2026-12-03, 0d`,
  Pie: `pie title Tools by category
  "Data" : 72
  "Text" : 58
  "Network" : 31
  "Security" : 40
  "Other" : 313`,
  Mindmap: `mindmap
  root((alttab))
    Data
      JSON
      CSV
    Network
      DNS
      SSL
    Security
      JWT
      Hashes`,
  Timeline: `timeline
  title Project history
  2025 : Idea
  2026 Q3 : Prototype : 100 tools
  2026 Q4 : Launch : 514 tools`,
  "Git graph": `gitGraph
  commit
  branch feature
  checkout feature
  commit
  commit
  checkout main
  merge feature
  commit`,
};

export default function Mermaid() {
  const [code, setCode] = usePref("mermaid:code", EXAMPLES.Flowchart);
  const [svg, setSvg] = useState("");
  const [err, setErr] = useState("");
  const [zoom, setZoom] = useState(1);
  const d = useDeferredValue(code);
  useEffect(() => {
    let c = false;
    renderMermaid(d, isDark()).then((s) => { if (!c) { setSvg(s); setErr(""); } }).catch((e) => { if (!c) setErr(String(e?.message ?? e).split("\n").slice(0, 4).join("\n")); });
    return () => { c = true; };
  }, [d]);
  const png = async () => {
    const img = new Image();
    const src = svg.replace(/<svg /, '<svg xmlns:xlink="http://www.w3.org/1999/xlink" ');
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(src)))}`;
    await img.decode();
    const c = document.createElement("canvas");
    const s = 2;
    c.width = img.naturalWidth * s; c.height = img.naturalHeight * s;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = isDark() ? "#0b0d12" : "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "diagram.png"; a.click(); });
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">{Object.keys(EXAMPLES).map((k) => <button key={k} onClick={() => setCode(EXAMPLES[k])} className="rounded-md border border-border px-2.5 py-1 text-[12px] text-muted hover:border-accent hover:text-accent">{k}</button>)}</div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Pane title="Mermaid"><CodeEditor value={code} onChange={setCode} lang="text" height="560px" /></Pane>
        <Pane title="Diagram" actions={<div className="flex items-center gap-1.5"><Button size="sm" onClick={() => setZoom(Math.max(0.25, zoom - 0.25))}>−</Button><span className="w-10 text-center text-[11px] text-muted">{Math.round(zoom * 100)}%</span><Button size="sm" onClick={() => setZoom(zoom + 0.25)}>+</Button><DownloadButton data={svg} filename="diagram.svg" type="image/svg+xml" label="SVG" /><Button size="sm" onClick={png} disabled={!svg}>PNG</Button><CopyButton text={`\`\`\`mermaid\n${code}\n\`\`\``} label="Markdown" /></div>}>
          {err && <div className="p-3"><Status kind="error"><pre className="font-mono text-[11.5px] whitespace-pre-wrap">{err}</pre></Status></div>}
          <div className="h-[560px] overflow-auto p-4"><div style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }} className={err ? "opacity-40" : ""} dangerouslySetInnerHTML={{ __html: svg }} /></div>
        </Pane>
      </div>
    </div>
  );
}
