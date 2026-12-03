"use client";

import { useCallback, useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronRight, Folder } from "lucide-react";
import type { ToolProps } from "..";
import { parseJson } from "@/lib/json";
import { usePref } from "@/lib/storage";
import { CodeEditor, CopyButton, FileDrop, Pane, Segmented, Status } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

/* eslint-disable @typescript-eslint/no-explicit-any */

const SAMPLE = JSON.stringify(
  {
    info: { name: "Shop API", description: "Orders and customers", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
    variable: [{ key: "baseUrl", value: "https://api.example.com/v1" }],
    auth: { type: "bearer", bearer: [{ key: "token", value: "{{token}}" }] },
    item: [
      {
        name: "Orders",
        item: [
          { name: "List orders", request: { method: "GET", url: { raw: "{{baseUrl}}/orders?status=paid&limit=20", host: ["{{baseUrl}}"], path: ["orders"], query: [{ key: "status", value: "paid" }, { key: "limit", value: "20" }] } }, response: [{ name: "OK", code: 200, body: '{"data":[{"id":"ord_1","total":42.5}],"next":null}' }] },
          { name: "Create order", request: { method: "POST", header: [{ key: "Content-Type", value: "application/json" }], body: { mode: "raw", raw: '{"customer":"cus_42","items":[{"sku":"KB-01","qty":2}]}' }, url: { raw: "{{baseUrl}}/orders", host: ["{{baseUrl}}"], path: ["orders"] } } },
          { name: "Get order", request: { method: "GET", url: { raw: "{{baseUrl}}/orders/:orderId", host: ["{{baseUrl}}"], path: ["orders", ":orderId"], variable: [{ key: "orderId", value: "ord_1" }] } } },
        ],
      },
      { name: "Health", request: { method: "GET", url: "{{baseUrl}}/health" } },
    ],
  },
  null,
  2,
);

function schemaOf(v: unknown): any {
  if (v === null) return { nullable: true };
  if (Array.isArray(v)) return { type: "array", items: v.length ? schemaOf(v[0]) : {} };
  if (typeof v === "object") return { type: "object", properties: Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, schemaOf(x)])) };
  if (typeof v === "number") return { type: Number.isInteger(v) ? "integer" : "number", example: v };
  return { type: typeof v, example: v };
}

function flatItems(items: any[], tags: string[] = []): { item: any; tags: string[] }[] {
  return items.flatMap((it) => (it.item ? flatItems(it.item, [...tags, it.name]) : [{ item: it, tags }]));
}

function urlParts(u: any) {
  const raw = typeof u === "string" ? u : u?.raw ?? "";
  const path = typeof u === "object" && u.path ? "/" + u.path.join("/") : raw.replace(/^(\{\{[^}]+\}\}|https?:\/\/[^/]+)/, "").split("?")[0];
  const query = typeof u === "object" && u.query ? u.query : Array.from(new URLSearchParams(raw.split("?")[1] ?? "").entries()).map(([key, value]) => ({ key, value }));
  return { raw, path: path.replace(/\/:(\w+)/g, "/{$1}").replace(/\{\{(\w+)\}\}/g, "{$1}") || "/", query };
}

function toOpenApi(col: any) {
  const vars = Object.fromEntries((col.variable ?? []).map((v: any) => [v.key, v.value]));
  const paths: Record<string, any> = {};
  for (const { item, tags } of flatItems(col.item ?? [])) {
    const r = item.request;
    if (!r) continue;
    const { path, query } = urlParts(r.url);
    const method = String(r.method ?? "GET").toLowerCase();
    const params = [
      ...[...path.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } })),
      ...query.filter((q: any) => !q.disabled).map((q: any) => ({ name: q.key, in: "query", schema: { type: /^\d+$/.test(q.value ?? "") ? "integer" : "string" }, ...(q.value ? { example: q.value } : {}) })),
      ...(r.header ?? []).filter((h: any) => !/^(content-type|authorization|accept)$/i.test(h.key)).map((h: any) => ({ name: h.key, in: "header", schema: { type: "string" }, example: h.value })),
    ];
    const op: any = { summary: item.name, ...(tags.length ? { tags: [tags[0]] } : {}), ...(params.length ? { parameters: params } : {}) };
    if (r.description) op.description = typeof r.description === "string" ? r.description : r.description.content;
    if (r.body?.mode === "raw" && r.body.raw) {
      let ex: unknown = r.body.raw;
      try { ex = JSON.parse(r.body.raw); } catch {}
      op.requestBody = { content: { [typeof ex === "string" ? "text/plain" : "application/json"]: { schema: schemaOf(ex), example: ex } } };
    } else if (r.body?.mode === "urlencoded" || r.body?.mode === "formdata") {
      const fields = r.body[r.body.mode] ?? [];
      op.requestBody = { content: { [r.body.mode === "formdata" ? "multipart/form-data" : "application/x-www-form-urlencoded"]: { schema: { type: "object", properties: Object.fromEntries(fields.map((f: any) => [f.key, { type: f.type === "file" ? "string" : "string", ...(f.type === "file" ? { format: "binary" } : {}) }])) } } } };
    }
    const responses: any = {};
    for (const res of item.response ?? []) {
      let ex: unknown = res.body;
      try { ex = JSON.parse(res.body); } catch {}
      responses[String(res.code ?? 200)] = { description: res.name ?? res.status ?? "Response", ...(res.body ? { content: { "application/json": { schema: schemaOf(ex), example: ex } } } : {}) };
    }
    op.responses = Object.keys(responses).length ? responses : { "200": { description: "Successful response" } };
    (paths[path] ??= {})[method] = op;
  }
  const doc: any = {
    openapi: "3.0.3",
    info: { title: col.info?.name ?? "API", version: "1.0.0", ...(col.info?.description ? { description: typeof col.info.description === "string" ? col.info.description : col.info.description.content } : {}) },
    servers: [{ url: String(vars.baseUrl ?? vars.base_url ?? vars.url ?? "https://api.example.com") }],
    paths,
  };
  if (col.auth?.type === "bearer") {
    doc.components = { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } } };
    doc.security = [{ bearerAuth: [] }];
  } else if (col.auth?.type === "basic") {
    doc.components = { securitySchemes: { basicAuth: { type: "http", scheme: "basic" } } };
    doc.security = [{ basicAuth: [] }];
  } else if (col.auth?.type === "apikey") {
    const kv = Object.fromEntries((col.auth.apikey ?? []).map((x: any) => [x.key, x.value]));
    doc.components = { securitySchemes: { apiKey: { type: "apiKey", in: kv.in ?? "header", name: kv.key ?? "X-API-Key" } } };
    doc.security = [{ apiKey: [] }];
  }
  return doc;
}

function ToOpenApi() {
  const [fmt, setFmt] = useState<"yaml" | "json">("yaml");
  const run = useCallback(
    async (input: string) => {
      const doc = toOpenApi(parseJson(input));
      const out = fmt === "json" ? JSON.stringify(doc, null, 2) : (await import("js-yaml")).dump(doc, { lineWidth: 140, noRefs: true });
      return { output: out, note: { kind: "ok" as const, text: `${Object.keys(doc.paths).length} paths converted` } };
    },
    [fmt],
  );
  return (
    <Transform
      id="postman-openapi"
      sample={SAMPLE}
      run={run}
      inputLang="json"
      outputLang={fmt}
      inputTitle="Postman collection (v2.0 / v2.1)"
      outputTitle="OpenAPI 3"
      downloadName={`openapi.${fmt}`}
      accept=".json"
      options={<Segmented value={fmt} onChange={setFmt} options={[["yaml", "YAML"], ["json", "JSON"]]} />}
    />
  );
}

const METHOD_COLOR: Record<string, string> = { GET: "text-ok", POST: "text-[oklch(0.65_0.16_50)]", PUT: "text-[oklch(0.6_0.12_230)]", PATCH: "text-[oklch(0.6_0.16_290)]", DELETE: "text-bad" };

function Viewer() {
  const [text, setText] = usePref("postman:view", SAMPLE);
  const [sel, setSel] = useState<any>(null);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const col = useMemo(() => {
    try {
      return { col: parseJson(text) as any };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [text]);

  const tree = (items: any[], depth: number, key: string): React.ReactNode =>
    items.map((it, i) => {
      const k = `${key}/${i}`;
      if (it.item)
        return (
          <div key={k}>
            <button onClick={() => setClosed((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })} className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-[13px] font-medium hover:bg-surface-2" style={{ paddingLeft: 8 + depth * 14 }}>
              <ChevronRight className={clsx("h-3.5 w-3.5 transition-transform", !closed.has(k) && "rotate-90")} />
              <Folder className="h-3.5 w-3.5 text-faint" /> {it.name}
            </button>
            {!closed.has(k) && tree(it.item, depth + 1, k)}
          </div>
        );
      const m = String(it.request?.method ?? "GET").toUpperCase();
      return (
        <button key={k} onClick={() => setSel(it)} className={clsx("flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[13px] hover:bg-surface-2", sel === it && "bg-accent-soft")} style={{ paddingLeft: 26 + depth * 14 }}>
          <span className={clsx("w-12 shrink-0 font-mono text-[10.5px] font-bold", METHOD_COLOR[m])}>{m}</span>
          <span className="truncate">{it.name}</span>
        </button>
      );
    });

  const r = sel?.request;
  const curl = r
    ? [
        `curl -X ${r.method ?? "GET"} '${typeof r.url === "string" ? r.url : r.url?.raw}'`,
        ...(r.header ?? []).map((h: any) => `  -H '${h.key}: ${h.value}'`),
        ...(r.body?.mode === "raw" ? [`  -d '${r.body.raw.replace(/'/g, "'\\''")}'`] : []),
      ].join(" \\\n")
    : "";

  return (
    <div className="space-y-4">
      <FileDrop onFiles={async (f) => setText(await f[0].text())} accept=".json" className="!p-4">
        <p className="text-[13px] font-medium">Drop a Postman collection .json, or edit the sample below</p>
      </FileDrop>
      {col.error && <Status kind="error">{col.error}</Status>}
      {col.col && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)]">
          <Pane title={col.col.info?.name ?? "Collection"} bodyClassName="max-h-[560px] overflow-auto p-1.5">
            {tree(col.col.item ?? [], 0, "")}
          </Pane>
          {sel ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
                <h3 className="font-semibold">{sel.name}</h3>
                <p className="mt-1 font-mono text-[13px] break-all">
                  <span className={clsx("mr-2 font-bold", METHOD_COLOR[String(r?.method ?? "GET").toUpperCase()])}>{r?.method ?? "GET"}</span>
                  {typeof r?.url === "string" ? r.url : r?.url?.raw}
                </p>
                {r?.description && <p className="mt-2 text-sm text-muted">{typeof r.description === "string" ? r.description : r.description.content}</p>}
              </div>
              {(r?.header ?? []).length > 0 && (
                <Pane title="Headers">
                  <table className="w-full text-[13px]"><tbody>{r.header.map((h: any, i: number) => <tr key={i} className="border-b border-border last:border-0"><td className="w-1/3 px-3.5 py-1.5 font-mono text-[12px] text-accent">{h.key}</td><td className="px-3.5 py-1.5 font-mono text-[12px] break-all">{h.value}</td></tr>)}</tbody></table>
                </Pane>
              )}
              {r?.body?.raw && (
                <Pane title="Body"><CodeEditor value={(() => { try { return JSON.stringify(JSON.parse(r.body.raw), null, 2); } catch { return r.body.raw; } })()} readOnly lang="json" minHeight="0" lineNumbers={false} /></Pane>
              )}
              <Pane title="As cURL" actions={<CopyButton text={curl} />}><pre className="overflow-x-auto p-3.5 font-mono text-[12px]">{curl}</pre></Pane>
              {(sel.response ?? []).map((res: any, i: number) => (
                <Pane key={i} title={`Example response · ${res.code ?? ""} ${res.name ?? ""}`}>
                  <CodeEditor value={(() => { try { return JSON.stringify(JSON.parse(res.body), null, 2); } catch { return res.body ?? ""; } })()} readOnly lang="json" minHeight="0" lineNumbers={false} />
                </Pane>
              ))}
            </div>
          ) : (
            <div className="grid place-items-center rounded-xl border border-dashed border-border p-10 text-sm text-muted">Pick a request on the left to see its details.</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Postman({ preset }: ToolProps) {
  return preset?.mode === "view" ? <Viewer /> : <ToOpenApi />;
}
