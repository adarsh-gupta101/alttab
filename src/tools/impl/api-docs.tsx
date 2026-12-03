"use client";

import { useMemo, useState } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import { Plus, Trash2 } from "lucide-react";
import clsx from "clsx";
import { Button, CopyButton, DownloadButton, Pane, Segmented, Select, Status, TextArea, TextInput } from "@/components/ui/kit";

type Endpoint = { method: string; path: string; summary: string; request: string; response: string; status: string };
const INITIAL: Endpoint[] = [
  { method: "GET", path: "/api/orders/{id}", summary: "Fetch a single order", request: "", status: "200", response: `{"id": 1842, "status": "paid", "total": 49.9, "currency": "EUR", "customer": {"id": 77, "email": "ada@example.com"}, "items": [{"sku": "TSHIRT-M", "qty": 2, "price": 19.95}], "created_at": "2026-11-30T09:15:11Z", "coupon": null}` },
  { method: "POST", path: "/api/orders", summary: "Create an order", status: "201", request: `{"customer_id": 77, "items": [{"sku": "TSHIRT-M", "qty": 2}], "coupon": "WELCOME10"}`, response: `{"id": 1843, "status": "pending", "total": 35.91}` },
];

type Row = { path: string; type: string; example: string; nullable: boolean };
function fields(v: unknown, prefix = "", out: Row[] = []): Row[] {
  if (Array.isArray(v)) {
    if (prefix) out.push({ path: prefix, type: `array<${v.length ? kind(v[0]) : "unknown"}>`, example: "", nullable: false });
    if (v.length && v[0] && typeof v[0] === "object") fields(v[0], `${prefix}[]`, out);
  } else if (v && typeof v === "object") {
    if (prefix) out.push({ path: prefix, type: "object", example: "", nullable: false });
    for (const [k, x] of Object.entries(v)) fields(x, prefix ? `${prefix}.${k}` : k, out);
  } else out.push({ path: prefix, type: v === null ? "null" : kind(v), example: v === null ? "null" : JSON.stringify(v), nullable: v === null });
  return out;
}
function kind(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  if (typeof v === "string") return /^\d{4}-\d{2}-\d{2}T/.test(v) ? "string (date-time)" : /^[^@\s]+@[^@\s]+$/.test(v) ? "string (email)" : /^https?:\/\//.test(v) ? "string (uri)" : /^[0-9a-f-]{36}$/i.test(v) ? "string (uuid)" : "string";
  return typeof v;
}
const table = (rows: Row[]) => rows.length ? ["| Field | Type | Example |", "| --- | --- | --- |", ...rows.map((r) => `| \`${r.path}\` | ${r.type}${r.nullable ? " \\| null" : ""} | ${r.example ? `\`${r.example.replace(/\|/g, "\\|").slice(0, 60)}\`` : ""} |`)].join("\n") : "_No fields._";

function openapiType(v: unknown): Record<string, unknown> {
  if (v === null) return { nullable: true };
  if (Array.isArray(v)) return { type: "array", items: v.length ? openapiType(v[0]) : {} };
  if (typeof v === "object") return { type: "object", properties: Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, openapiType(x)])) };
  const k = kind(v);
  const m = /^string \((.+)\)$/.exec(k);
  return { type: m ? "string" : k, ...(m ? { format: m[1] } : {}), example: v };
}

export default function ApiDocs() {
  const [title, setTitle] = useState("Orders API");
  const [base, setBase] = useState("https://api.example.com");
  const [eps, setEps] = useState<Endpoint[]>(INITIAL);
  const [sel, setSel] = useState(0);
  const [view, setView] = useState<"preview" | "markdown" | "openapi">("preview");
  const parsed = eps.map((e) => { try { return { req: e.request.trim() ? JSON.parse(e.request) : undefined, res: e.response.trim() ? JSON.parse(e.response) : undefined, err: "" }; } catch (x) { return { req: undefined, res: undefined, err: (x as Error).message }; } });
  const md = useMemo(() => {
    const out = [`# ${title}`, "", `Base URL: \`${base}\``, "", "## Endpoints", "", ...eps.map((e) => `- [\`${e.method} ${e.path}\`](#${(e.method + "-" + e.path).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}) ${e.summary}`), ""];
    eps.forEach((e, i) => {
      const p = parsed[i];
      out.push(`## ${e.method} ${e.path}`, "", e.summary, "");
      const pathParams = [...e.path.matchAll(/\{(\w+)\}|:(\w+)/g)].map((m) => m[1] ?? m[2]);
      if (pathParams.length) out.push("### Path parameters", "", "| Name | Type | Required |", "| --- | --- | --- |", ...pathParams.map((n) => `| \`${n}\` | string | yes |`), "");
      if (p.req !== undefined) out.push("### Request body", "", table(fields(p.req)), "", "```json", JSON.stringify(p.req, null, 2), "```", "");
      out.push(`### Response \`${e.status}\``, "", p.res !== undefined ? table(fields(p.res)) : "_Empty body._", "");
      if (p.res !== undefined) out.push("```json", JSON.stringify(p.res, null, 2), "```", "");
      out.push("### Example", "", "```bash", `curl -X ${e.method} '${base}${e.path.replace(/\{(\w+)\}/g, "1")}' \\\n  -H 'Authorization: Bearer $TOKEN'${p.req !== undefined ? ` \\\n  -H 'Content-Type: application/json' \\\n  -d '${JSON.stringify(p.req)}'` : ""}`, "```", "");
    });
    return out.join("\n");
  }, [title, base, eps, parsed]);
  const openapi = useMemo(() => {
    const paths: Record<string, Record<string, unknown>> = {};
    eps.forEach((e, i) => {
      const p = parsed[i];
      const key = e.path.replace(/:(\w+)/g, "{$1}");
      const params = [...key.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } }));
      (paths[key] ??= {})[e.method.toLowerCase()] = { summary: e.summary, ...(params.length ? { parameters: params } : {}), ...(p.req !== undefined ? { requestBody: { required: true, content: { "application/json": { schema: openapiType(p.req) } } } } : {}), responses: { [e.status]: { description: e.summary || "OK", ...(p.res !== undefined ? { content: { "application/json": { schema: openapiType(p.res) } } } : {}) } } };
    });
    return JSON.stringify({ openapi: "3.1.0", info: { title, version: "1.0.0" }, servers: [{ url: base }], paths }, null, 2);
  }, [title, base, eps, parsed]);
  const html = useMemo(() => DOMPurify.sanitize(marked.parse(md, { gfm: true, async: false }) as string), [md]);
  const e = eps[sel];
  const upd = (k: keyof Endpoint, v: string) => setEps(eps.map((x, i) => (i === sel ? { ...x, [k]: v } : x)));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2"><TextInput value={title} onChange={(x) => setTitle(x.target.value)} placeholder="API title" /><TextInput value={base} onChange={(x) => setBase(x.target.value)} placeholder="Base URL" className="font-mono" /></div>
        <div className="flex flex-wrap gap-1.5">
          {eps.map((x, i) => <button key={i} onClick={() => setSel(i)} className={clsx("rounded-lg border px-2.5 py-1 font-mono text-[12px]", i === sel ? "border-accent bg-accent-soft text-accent" : "border-border")}>{x.method} {x.path}</button>)}
          <Button size="sm" onClick={() => { setEps([...eps, { method: "GET", path: "/api/new", summary: "", request: "", response: "{}", status: "200" }]); setSel(eps.length); }}><Plus className="h-3.5 w-3.5" /></Button>
        </div>
        {e && (
          <div className="space-y-2 rounded-xl border border-border bg-surface p-3 shadow-card">
            <div className="flex gap-2">
              <Select value={e.method} onChange={(v) => upd("method", v)} options={["GET", "POST", "PUT", "PATCH", "DELETE"]} />
              <TextInput value={e.path} onChange={(x) => upd("path", x.target.value)} className="flex-1 font-mono" />
              <TextInput value={e.status} onChange={(x) => upd("status", x.target.value)} className="w-16 font-mono" />
              <Button size="sm" onClick={() => { setEps(eps.filter((_, i) => i !== sel)); setSel(0); }} disabled={eps.length < 2}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
            <TextInput value={e.summary} onChange={(x) => upd("summary", x.target.value)} placeholder="Summary" className="w-full" />
            <Pane title="Request body JSON (optional)"><TextArea value={e.request} onChange={(x) => upd("request", x.target.value)} rows={5} /></Pane>
            <Pane title="Response JSON"><TextArea value={e.response} onChange={(x) => upd("response", x.target.value)} rows={9} /></Pane>
            {parsed[sel]?.err && <Status kind="error">{parsed[sel].err}</Status>}
          </div>
        )}
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-2"><Segmented value={view} onChange={setView} size="sm" options={[["preview", "Preview"], ["markdown", "Markdown"], ["openapi", "OpenAPI 3.1"]]} /><div className="ml-auto flex gap-2"><CopyButton text={view === "openapi" ? openapi : md} /><DownloadButton data={view === "openapi" ? openapi : md} filename={view === "openapi" ? "openapi.json" : "API.md"} /></div></div>
        <div className="h-[760px] overflow-auto rounded-xl border border-border bg-surface">
          {view === "preview" ? <article className="prose-md px-6 py-4" dangerouslySetInnerHTML={{ __html: html }} /> : <pre className="p-4 font-mono text-[12px]">{view === "openapi" ? openapi : md}</pre>}
        </div>
      </div>
    </div>
  );
}
