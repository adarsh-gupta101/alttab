"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, downloadBlob, Pane, Segmented, Toggle } from "@/components/ui/kit";

const HTML = `<main class="card">
  <h1>Hello, alttab 👋</h1>
  <p>Edit the HTML, CSS and JS. The preview updates as you type.</p>
  <button id="btn">Clicked 0 times</button>
</main>`;
const CSS = `body {
  font-family: system-ui, sans-serif;
  display: grid;
  place-items: center;
  min-height: 100vh;
  margin: 0;
  background: linear-gradient(135deg, #eef2ff, #fdf2f8);
}
.card {
  background: white;
  padding: 2rem 2.5rem;
  border-radius: 16px;
  box-shadow: 0 10px 40px rgb(0 0 0 / 0.08);
  text-align: center;
}
button {
  font: inherit;
  padding: 0.6rem 1.2rem;
  border: 0;
  border-radius: 10px;
  background: #6d5cff;
  color: white;
  cursor: pointer;
}`;
const JS = `let n = 0;
const btn = document.getElementById("btn");
btn.addEventListener("click", () => {
  n++;
  btn.textContent = \`Clicked \${n} time\${n === 1 ? "" : "s"}\`;
  console.log("click", n);
});`;

type Log = { level: string; text: string };

export default function Playground() {
  const [html, setHtml] = usePref("pg:html", HTML);
  const [css, setCss] = usePref("pg:css", CSS);
  const [js, setJs] = usePref("pg:js", JS);
  const [tab, setTab] = useState<"html" | "css" | "js">("html");
  const [auto, setAuto] = useState(true);
  const [logs, setLogs] = useState<Log[]>([]);
  const [run, setRun] = useState(0);
  const dh = useDeferredValue(html);
  const dc = useDeferredValue(css);
  const dj = useDeferredValue(js);

  const doc = useMemo(() => {
    void run;
    const bridge = `<script>(function(){const send=(level,args)=>parent.postMessage({__alttab:1,level,text:args.map(a=>{try{return typeof a==="object"?JSON.stringify(a):String(a)}catch{return String(a)}}).join(" ")},"*");["log","info","warn","error"].forEach(l=>{const o=console[l];console[l]=(...a)=>{send(l,a);o.apply(console,a)}});window.addEventListener("error",e=>send("error",[e.message+" (line "+e.lineno+")"]));window.addEventListener("unhandledrejection",e=>send("error",["Unhandled rejection: "+e.reason]));})();<\/script>`;
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${bridge}<style>${auto ? dc : css}</style></head><body>${auto ? dh : html}<script>${(auto ? dj : js).replace(/<\/script/gi, "<\\/script")}<\/script></body></html>`;
  }, [dh, dc, dj, auto, run, html, css, js]);

  useEffect(() => {
    setLogs([]);
  }, [doc]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.data?.__alttab) setLogs((l) => [...l.slice(-199), { level: e.data.level, text: e.data.text }]);
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);

  const value = tab === "html" ? html : tab === "css" ? css : js;
  const setValue = tab === "html" ? setHtml : tab === "css" ? setCss : setJs;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={tab} onChange={setTab} options={[["html", "HTML"], ["css", "CSS"], ["js", "JavaScript"]]} />
        <Toggle checked={auto} onChange={setAuto} label="Live update" />
        {!auto && <Button size="sm" variant="primary" onClick={() => setRun(run + 1)}>Run</Button>}
        <Button size="sm" className="ml-auto" onClick={() => downloadBlob(doc.replace(/<script>\(function\(\)\{const send[\s\S]*?<\/script>/, ""), "index.html", "text/html")}><Download className="h-3.5 w-3.5" /> Export HTML</Button>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Pane title={tab.toUpperCase()} bodyClassName="h-[520px] overflow-auto">
          <CodeEditor key={tab} value={value} onChange={setValue} lang={tab === "js" ? "javascript" : tab} minHeight="520px" />
        </Pane>
        <div className="flex flex-col gap-3">
          <div className="h-[360px] overflow-hidden rounded-xl border border-border bg-white shadow-card">
            <iframe title="Preview" sandbox="allow-scripts allow-modals allow-forms" srcDoc={doc} className="h-full w-full" />
          </div>
          <Pane title={`Console (${logs.length})`} actions={<Button size="sm" variant="ghost" onClick={() => setLogs([])}><Trash2 className="h-3.5 w-3.5" /></Button>} bodyClassName="h-[146px] overflow-auto">
            <ul className="font-mono text-[12px]">
              {logs.map((l, i) => <li key={i} className={`border-b border-border px-3 py-1 ${l.level === "error" ? "bg-bad/8 text-bad" : l.level === "warn" ? "bg-warn/10 text-warn" : ""}`}>{l.text}</li>)}
            </ul>
          </Pane>
        </div>
      </div>
    </div>
  );
}
