"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { deflateSync, inflateSync, strToU8, strFromU8 } from "fflate";
import { usePref } from "@/lib/storage";
import { CodeEditor, CopyButton, Pane, Segmented, Status, TextInput } from "@/components/ui/kit";

const ALPHA = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";

/** PlantUML text encoding: raw deflate + a custom base64 alphabet. */
export function plantEncode(src: string) {
  const d = deflateSync(strToU8(src), { level: 9 });
  let out = "";
  for (let i = 0; i < d.length; i += 3) {
    const b1 = d[i], b2 = d[i + 1] ?? 0, b3 = d[i + 2] ?? 0;
    out += ALPHA[b1 >> 2] + ALPHA[((b1 & 3) << 4) | (b2 >> 4)] + ALPHA[((b2 & 15) << 2) | (b3 >> 6)] + ALPHA[b3 & 63];
  }
  return out;
}
export function plantDecode(s: string) {
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    const [c1, c2, c3, c4] = [0, 1, 2, 3].map((k) => ALPHA.indexOf(s[i + k] ?? "0"));
    bytes.push((c1 << 2) | (c2 >> 4), ((c2 & 15) << 4) | (c3 >> 2), ((c3 & 3) << 6) | c4);
  }
  return strFromU8(inflateSync(Uint8Array.from(bytes)));
}

const SAMPLES: Record<string, string> = {
  Sequence: `@startuml
actor User
participant "alttab" as A
participant "Edge fn" as E
User -> A: paste domain
A -> E: GET /api/ssl?host=example.com
E --> A: certificate chain
A --> User: expiry in 61 days
@enduml`,
  Class: `@startuml
class Tool {
  +slug : String
  +name : String
  +run(input) : Output
}
class Category
Category "1" o-- "*" Tool
Tool <|-- NetworkTool
@enduml`,
  Activity: `@startuml
start
:Paste input;
if (valid?) then (yes)
  :Transform;
  :Show output;
else (no)
  :Highlight error;
endif
stop
@enduml`,
  Component: `@startuml
package "Browser" {
  [UI] --> [Tool runtime]
}
cloud "Cloudflare" {
  [Pages] --> [Functions]
}
[Tool runtime] ..> [Functions] : fetch
@enduml`,
  Mindmap: `@startmindmap
* alttab
** Data
*** JSON
*** CSV
** Network
*** DNS
*** SSL
@endmindmap`,
};

export default function PlantUml() {
  const [code, setCode] = usePref("plantuml:code", SAMPLES.Sequence);
  const [fmt, setFmt] = useState<"svg" | "png" | "txt">("svg");
  const [server, setServer] = usePref("plantuml:server", "https://www.plantuml.com/plantuml");
  const [decodeIn, setDecodeIn] = useState("");
  const [loaded, setLoaded] = useState<"" | "ok" | "err">("");
  const d = useDeferredValue(code);
  const enc = useMemo(() => plantEncode(d), [d]);
  const url = `${server.replace(/\/$/, "")}/${fmt}/${enc}`;
  const decoded = useMemo(() => { if (!decodeIn.trim()) return ""; try { return plantDecode(decodeIn.trim().replace(/^.*\/(?:svg|png|txt|uml)\//, "").replace(/^~1/, "")); } catch (e) { return `Error: ${(e as Error).message}`; } }, [decodeIn]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {Object.keys(SAMPLES).map((k) => <button key={k} onClick={() => setCode(SAMPLES[k])} className="rounded-md border border-border px-2.5 py-1 text-[12px] text-muted hover:border-accent hover:text-accent">{k}</button>)}
        <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2"><Segmented value={fmt} onChange={setFmt} size="sm" options={[["svg", "SVG"], ["png", "PNG"], ["txt", "ASCII"]]} /><TextInput value={server} onChange={(e) => setServer(e.target.value)} className="w-full font-mono text-[12px] sm:w-72" title="PlantUML server (use your own for private diagrams)" /></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="PlantUML"><CodeEditor value={code} onChange={setCode} lang="text" height="520px" /></Pane>
        <Pane title="Rendered by the PlantUML server" actions={<div className="flex gap-2"><CopyButton text={url} label="Image URL" /><CopyButton text={`![diagram](${url})`} label="Markdown" /></div>}>
          <div className="flex h-[520px] items-start justify-center overflow-auto bg-white p-4">
            {fmt === "txt" ? <iframe title="ascii" src={url} className="h-full w-full" /> : (/* eslint-disable-next-line @next/next/no-img-element */ <img key={url} src={url} alt="PlantUML diagram" onLoad={() => setLoaded("ok")} onError={() => setLoaded("err")} className="max-w-none" />)}
          </div>
        </Pane>
      </div>
      {loaded === "err" && <Status kind="error">The server couldn&apos;t render this diagram (syntax error or server unreachable).</Status>}
      <Status kind="info">The diagram source is compressed into the URL and rendered by the server you choose (default: plantuml.com). Self-host <code>plantuml/plantuml-server</code> for private diagrams.</Status>
      <Pane title="Encoded text" actions={<CopyButton text={enc} />}><p className="max-h-20 overflow-auto p-3 font-mono text-[11px] break-all text-muted">{enc}</p></Pane>
      <Pane title="Decode a PlantUML URL or encoded string">
        <div className="space-y-2 p-3"><TextInput value={decodeIn} onChange={(e) => setDecodeIn(e.target.value)} placeholder="https://www.plantuml.com/plantuml/svg/SoWkIImgAStDuNBAJrBGjLDmpCbCJbMmKiX8pSd9vt98pKi1IW80" className="w-full font-mono text-[12px]" />{decoded && <pre className="overflow-x-auto rounded-lg bg-surface-2 p-3 font-mono text-[12px]">{decoded}</pre>}</div>
      </Pane>
    </div>
  );
}
