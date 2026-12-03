"use client";

import { useEffect, useMemo, useState } from "react";
import { SourceMapConsumer, SourceMapGenerator, type RawSourceMap } from "source-map-js";
import { usePref } from "@/lib/storage";
import { CopyButton, FileDrop, Pane, Status, TextArea } from "@/components/ui/kit";

function sampleMap() {
  const g = new SourceMapGenerator({ file: "app.min.js" });
  const src = "src/checkout.ts";
  const mappings: [number, number, number, number, string?][] = [[1, 0, 1, 0], [1, 9, 3, 9, "pay"], [1, 40, 5, 4], [1, 58, 6, 10, "chargeCard"], [1, 112, 9, 6], [1, 140, 12, 2, "renderTotal"]];
  for (const [gl, gc, ol, oc, name] of mappings) g.addMapping({ generated: { line: gl, column: gc }, original: { line: ol, column: oc }, source: src, name });
  g.setSourceContent(src, `import { stripe } from "./stripe";

export async function pay(order: Order) {
  // validate first
  if (!order.items.length) throw new Error("empty cart");
  const res = await chargeCard(order.card, order.total);
  if (!res.ok) {
    // surfaced to the user
    throw new PaymentError(res.code);
  }
  return res;
  renderTotal(order);
}
`);
  return JSON.stringify(JSON.parse(g.toString()), null, 2);
}

const SAMPLE_TRACE = `TypeError: Cannot read properties of undefined (reading 'length')
    at pay (https://shop.example.com/assets/app.min.js:1:45)
    at https://shop.example.com/assets/app.min.js:1:120
    at chargeCard (https://shop.example.com/assets/app.min.js:1:60)`;

export default function SourceMap() {
  const [map, setMap] = usePref("sourcemap:map", "");
  const [trace, setTrace] = usePref("sourcemap:trace", SAMPLE_TRACE);
  const [sample, setSample] = useState("");
  useEffect(() => setSample(sampleMap()), []);
  const raw = map || sample;
  const { consumer, err, info } = useMemo(() => {
    if (!raw.trim()) return { consumer: null, err: "", info: null };
    try {
      let txt = raw.trim();
      const inline = /sourceMappingURL=data:application\/json(?:;charset=[\w-]+)?;base64,([A-Za-z0-9+/=]+)/.exec(txt);
      if (inline) txt = new TextDecoder().decode(Uint8Array.from(atob(inline[1]), (c) => c.charCodeAt(0)));
      const json = JSON.parse(txt) as RawSourceMap & { sections?: unknown };
      if (json.sections) throw new Error("Indexed (sectioned) source maps aren't supported; flatten the map first.");
      const c = new SourceMapConsumer(json);
      let count = 0;
      c.eachMapping(() => count++);
      return { consumer: c, err: "", info: { version: json.version, file: json.file, sources: c.sources, names: json.names?.length ?? 0, mappings: count, withContent: c.sources.filter((s) => c.sourceContentFor(s, true) != null).length } };
    } catch (e) {
      return { consumer: null, err: (e as Error).message, info: null };
    }
  }, [raw]);
  const resolved = useMemo(() => {
    if (!consumer) return [];
    return trace.split(/\r?\n/).map((line) => {
      const m = /^(.*?)(?:\(|@|\s)?((?:https?|file|webpack):\/\/[^\s)]+?|[^\s()]+\.m?js):(\d+):(\d+)\)?\s*$/.exec(line) ?? /:(\d+):(\d+)\)?\s*$/.exec(line);
      if (!m) return { line, orig: null as null | { source: string | null; line: number | null; column: number | null; name: string | null }, ctx: "" };
      const ln = +m[m.length - 2], col = +m[m.length - 1];
      const o = consumer.originalPositionFor({ line: ln, column: Math.max(0, col - 1), bias: SourceMapConsumer.GREATEST_LOWER_BOUND });
      const fallback = o.source ? o : consumer.originalPositionFor({ line: ln, column: Math.max(0, col - 1), bias: SourceMapConsumer.LEAST_UPPER_BOUND });
      let ctx = "";
      if (fallback.source && fallback.line) {
        const content = consumer.sourceContentFor(fallback.source, true);
        if (content) { const ls = content.split("\n"); ctx = ls.slice(Math.max(0, fallback.line - 3), fallback.line + 2).map((t, i) => { const n = Math.max(1, fallback.line! - 2) + i; return `${n === fallback.line ? ">" : " "} ${String(n).padStart(4)} | ${t}${n === fallback.line ? `\n       | ${" ".repeat(fallback.column ?? 0)}^` : ""}`; }).join("\n"); }
      }
      return { line, orig: fallback.source ? fallback : null, ctx };
    });
  }, [consumer, trace]);
  const out = resolved.map((r) => (r.orig ? `    at ${r.orig.name ?? (/at (\S+) \(/.exec(r.line)?.[1] ?? "<anonymous>")} (${r.orig.source}:${r.orig.line}:${(r.orig.column ?? 0) + 1})` : r.line)).join("\n");
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <Pane title={map ? "Source map (.map JSON, or JS with inline sourceMappingURL)" : "Source map: using a built-in sample, paste or drop yours"}><TextArea value={map} onChange={(e) => setMap(e.target.value)} rows={10} placeholder={sample.slice(0, 400)} /></Pane>
          <FileDrop onFiles={async (f) => setMap(await f[0].text())} accept=".map,.json,.js" className="!p-3"><p className="text-[12.5px]">Drop a .js.map file</p></FileDrop>
        </div>
        <Pane title="Minified stack trace (or file:line:col positions, one per line)"><TextArea value={trace} onChange={(e) => setTrace(e.target.value)} rows={13} /></Pane>
      </div>
      {err && <Status kind="error">{err}</Status>}
      {info && <Status kind="ok">Source map v{info.version}{info.file ? ` for ${info.file}` : ""} · {info.sources.length} sources ({info.withContent} with embedded content) · {info.mappings.toLocaleString()} mappings · {info.names} names</Status>}
      {consumer && (
        <>
          <Pane title="Original stack trace" actions={<CopyButton text={out} />}><pre className="overflow-x-auto p-3.5 font-mono text-[12.5px]">{out}</pre></Pane>
          {resolved.filter((r) => r.ctx).map((r, i) => (
            <Pane key={i} title={`${r.orig?.source}:${r.orig?.line}:${(r.orig?.column ?? 0) + 1}${r.orig?.name ? ` (${r.orig.name})` : ""}`}><pre className="overflow-x-auto p-3.5 font-mono text-[12px]">{r.ctx}</pre></Pane>
          ))}
          {info && <Pane title="Sources in this map"><ul className="max-h-52 overflow-auto p-3 font-mono text-[12px] text-muted">{info.sources.map((s) => <li key={s}>{s}</li>)}</ul></Pane>}
        </>
      )}
    </div>
  );
}
