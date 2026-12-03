"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CodeEditor, CopyButton, DownloadButton, FileDrop, Pane, Status } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */

const SAMPLE = `openapi: 3.0.3
info:
  title: Shop API
  version: 1.2.0
  description: Orders and customers.
servers:
  - url: https://api.example.com/v1
paths:
  /orders:
    get:
      summary: List orders
      tags: [Orders]
      parameters:
        - name: status
          in: query
          schema: { type: string, enum: [pending, paid, shipped] }
        - name: limit
          in: query
          schema: { type: integer, default: 20, maximum: 100 }
      responses:
        "200":
          description: A page of orders
          content:
            application/json:
              schema:
                type: object
                properties:
                  data: { type: array, items: { $ref: "#/components/schemas/Order" } }
                  next: { type: string, nullable: true }
    post:
      summary: Create an order
      tags: [Orders]
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: "#/components/schemas/NewOrder" }
      responses:
        "201": { description: Created, content: { application/json: { schema: { $ref: "#/components/schemas/Order" } } } }
        "422": { description: Validation error }
  /orders/{orderId}:
    get:
      summary: Get one order
      tags: [Orders]
      parameters:
        - { name: orderId, in: path, required: true, schema: { type: string } }
      responses:
        "200": { description: OK, content: { application/json: { schema: { $ref: "#/components/schemas/Order" } } } }
        "404": { description: Not found }
components:
  schemas:
    NewOrder:
      type: object
      required: [customerId, items]
      properties:
        customerId: { type: string }
        items: { type: array, items: { $ref: "#/components/schemas/LineItem" } }
        note: { type: string }
    Order:
      allOf:
        - $ref: "#/components/schemas/NewOrder"
        - type: object
          required: [id, status, total]
          properties:
            id: { type: string }
            status: { type: string, enum: [pending, paid, shipped] }
            total: { type: number, format: double }
            createdAt: { type: string, format: date-time }
    LineItem:
      type: object
      required: [sku, qty]
      properties:
        sku: { type: string }
        qty: { type: integer, minimum: 1 }
`;

async function load(text: string): Promise<any> {
  const t = text.trim();
  if (t.startsWith("{")) return JSON.parse(t);
  return (await import("js-yaml")).load(t);
}

const resolveRef = (doc: any, ref: string) => ref.replace(/^#\//, "").split("/").reduce((o: any, k) => o?.[k.replace(/~1/g, "/").replace(/~0/g, "~")], doc);
const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"];
const MCOLOR: Record<string, string> = { get: "bg-ok/15 text-ok", post: "bg-[oklch(0.65_0.16_50/0.15)] text-[oklch(0.6_0.16_50)]", put: "bg-[oklch(0.6_0.12_230/0.15)] text-[oklch(0.55_0.12_230)]", patch: "bg-[oklch(0.6_0.16_290/0.15)] text-[oklch(0.55_0.16_290)]", delete: "bg-bad/15 text-bad" };

/* ───── validation ───── */
function validate(doc: any): { level: "error" | "warning"; path: string; msg: string }[] {
  const out: { level: "error" | "warning"; path: string; msg: string }[] = [];
  const v3 = typeof doc?.openapi === "string";
  if (!v3 && !doc?.swagger) out.push({ level: "error", path: "/", msg: "Missing `openapi` (3.x) or `swagger` (2.0) version field." });
  if (v3 && !/^3\.\d+\.\d+$/.test(doc.openapi)) out.push({ level: "warning", path: "openapi", msg: `Version should look like 3.0.3 or 3.1.0, got “${doc.openapi}”.` });
  if (!doc?.info?.title) out.push({ level: "error", path: "info.title", msg: "info.title is required." });
  if (!doc?.info?.version) out.push({ level: "error", path: "info.version", msg: "info.version is required." });
  if (!doc?.paths || typeof doc.paths !== "object") out.push({ level: "error", path: "paths", msg: "paths is required." });
  const opIds = new Map<string, string>();
  const walkRefs = (o: any, path: string) => {
    if (!o || typeof o !== "object") return;
    if (typeof o.$ref === "string" && o.$ref.startsWith("#/") && resolveRef(doc, o.$ref) === undefined) out.push({ level: "error", path, msg: `Broken $ref: ${o.$ref}` });
    for (const [k, v] of Object.entries(o)) walkRefs(v, `${path}.${k}`);
  };
  walkRefs(doc, "$");
  for (const [p, item] of Object.entries<any>(doc?.paths ?? {})) {
    if (!p.startsWith("/")) out.push({ level: "error", path: `paths.${p}`, msg: "Path must start with /." });
    const templ = [...p.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    for (const m of METHODS) {
      const op = item?.[m];
      if (!op) continue;
      const loc = `${m.toUpperCase()} ${p}`;
      if (!op.responses || !Object.keys(op.responses).length) out.push({ level: "error", path: loc, msg: "Operation has no responses." });
      if (op.operationId) {
        if (opIds.has(op.operationId)) out.push({ level: "error", path: loc, msg: `Duplicate operationId “${op.operationId}” (also used by ${opIds.get(op.operationId)}).` });
        opIds.set(op.operationId, loc);
      } else out.push({ level: "warning", path: loc, msg: "No operationId (code generators will invent one)." });
      const params = [...(item.parameters ?? []), ...(op.parameters ?? [])].map((x: any) => (x.$ref ? resolveRef(doc, x.$ref) : x)).filter(Boolean);
      for (const t of templ) if (!params.some((x: any) => x.in === "path" && x.name === t)) out.push({ level: "error", path: loc, msg: `Path parameter {${t}} is not declared.` });
      for (const x of params) {
        if (x.in === "path" && !x.required) out.push({ level: "error", path: loc, msg: `Path parameter “${x.name}” must have required: true.` });
        if (x.in === "path" && !templ.includes(x.name)) out.push({ level: "error", path: loc, msg: `Path parameter “${x.name}” is not in the URL template.` });
      }
      if (["get", "delete", "head"].includes(m) && op.requestBody) out.push({ level: "warning", path: loc, msg: `${m.toUpperCase()} with a request body is not well supported by clients.` });
      if (!op.summary && !op.description) out.push({ level: "warning", path: loc, msg: "No summary or description." });
    }
  }
  return out;
}

/* ───── TypeScript generation ───── */
function tsType(s: any, doc: any, depth = 0): string {
  if (!s) return "unknown";
  if (s.$ref) return s.$ref.split("/").pop();
  if (depth > 8) return "unknown";
  if (s.allOf) return s.allOf.map((x: any) => tsType(x, doc, depth + 1)).join(" & ");
  if (s.oneOf || s.anyOf) return (s.oneOf ?? s.anyOf).map((x: any) => tsType(x, doc, depth + 1)).join(" | ");
  if (s.enum) return s.enum.map((e: unknown) => JSON.stringify(e)).join(" | ");
  const nul = s.nullable || (Array.isArray(s.type) && s.type.includes("null")) ? " | null" : "";
  const t = Array.isArray(s.type) ? s.type.find((x: string) => x !== "null") : s.type;
  if (t === "array") return `Array<${tsType(s.items, doc, depth + 1)}>${nul}`;
  if (t === "object" || s.properties) {
    const req = new Set(s.required ?? []);
    const props = Object.entries<any>(s.properties ?? {}).map(([k, v]) => `${"  ".repeat(depth + 1)}${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}${req.has(k) ? "" : "?"}: ${tsType(v, doc, depth + 1)};`);
    const extra = s.additionalProperties ? [`${"  ".repeat(depth + 1)}[key: string]: ${s.additionalProperties === true ? "unknown" : tsType(s.additionalProperties, doc, depth + 1)};`] : [];
    return `{\n${[...props, ...extra].join("\n")}\n${"  ".repeat(depth)}}${nul}`;
  }
  if (t === "integer" || t === "number") return "number" + nul;
  if (t === "boolean") return "boolean" + nul;
  if (t === "string") return (s.format === "binary" ? "Blob" : "string") + nul;
  return "unknown";
}

function genTs(doc: any) {
  const lines: string[] = [`// Generated from ${doc.info?.title ?? "OpenAPI"} ${doc.info?.version ?? ""}`, ""];
  const schemas = doc.components?.schemas ?? doc.definitions ?? {};
  for (const [name, s] of Object.entries<any>(schemas)) lines.push(`export type ${name} = ${tsType(s, doc)};`, "");
  const base = doc.servers?.[0]?.url ?? (doc.host ? `https://${doc.host}${doc.basePath ?? ""}` : "");
  lines.push(`const BASE_URL = ${JSON.stringify(base)};`, "", "async function request<T>(method: string, path: string, opts: { query?: Record<string, unknown>; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {", "  const url = new URL(BASE_URL + path);", "  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));", "  const res = await fetch(url, {", "    method,", '    headers: { "Content-Type": "application/json", ...opts.headers },', "    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),", "  });", "  if (!res.ok) throw new Error(`${method} ${path} failed: ${res.status}`);", "  return (res.status === 204 ? undefined : await res.json()) as T;", "}", "");
  for (const [p, item] of Object.entries<any>(doc.paths ?? {})) {
    for (const m of METHODS) {
      const op = item?.[m];
      if (!op) continue;
      const name = op.operationId ?? `${m}${p.replace(/\{(\w+)\}/g, "By_$1").split(/[^A-Za-z0-9]+/).filter(Boolean).map((w: string) => w[0].toUpperCase() + w.slice(1)).join("")}`;
      const params = [...(item.parameters ?? []), ...(op.parameters ?? [])].map((x: any) => (x.$ref ? resolveRef(doc, x.$ref) : x)).filter(Boolean);
      const pathP = params.filter((x: any) => x.in === "path");
      const queryP = params.filter((x: any) => x.in === "query");
      const bodySchema = op.requestBody?.content?.["application/json"]?.schema;
      const ok = Object.entries<any>(op.responses ?? {}).find(([c]) => /^2/.test(c))?.[1];
      const resType = ok?.content?.["application/json"]?.schema ? tsType(ok.content["application/json"].schema, doc) : "void";
      const args = [...pathP.map((x: any) => `${x.name}: ${tsType(x.schema, doc)}`), ...(queryP.length ? [`query: { ${queryP.map((x: any) => `${x.name}${x.required ? "" : "?"}: ${tsType(x.schema, doc)}`).join("; ")} } = {}`] : []), ...(bodySchema ? [`body: ${tsType(bodySchema, doc)}`] : [])];
      lines.push(`/** ${op.summary ?? `${m.toUpperCase()} ${p}`} */`, `export function ${name}(${args.join(", ")}) {`, `  return request<${resType}>(${JSON.stringify(m.toUpperCase())}, \`${p.replace(/\{(\w+)\}/g, "${encodeURIComponent($1)}")}\`${queryP.length || bodySchema ? `, { ${[queryP.length ? "query" : "", bodySchema ? "body" : ""].filter(Boolean).join(", ")} }` : ""});`, "}", "");
    }
  }
  return lines.join("\n");
}

function SchemaView({ s, doc, depth = 0 }: { s: any; doc: any; depth?: number }) {
  if (!s) return null;
  if (s.$ref) {
    const target = resolveRef(doc, s.$ref);
    return <span><span className="text-accent">{s.$ref.split("/").pop()}</span>{depth < 3 && target && <SchemaView s={target} doc={doc} depth={depth + 1} />}</span>;
  }
  if (s.allOf) return <span>{s.allOf.map((x: any, i: number) => <SchemaView key={i} s={x} doc={doc} depth={depth} />)}</span>;
  if (s.type === "array") return <span>array of <SchemaView s={s.items} doc={doc} depth={depth} /></span>;
  if (s.properties) {
    const req = new Set(s.required ?? []);
    return (
      <div className="mt-1 ml-3 border-l border-border pl-3">
        {Object.entries<any>(s.properties).map(([k, v]) => (
          <div key={k} className="py-0.5">
            <span className="font-medium">{k}</span>{req.has(k) && <span className="text-bad">*</span>} <span className="text-muted">{v.type ?? ""}{v.format ? ` (${v.format})` : ""}{v.enum ? ` · ${v.enum.join(" | ")}` : ""}</span>
            {(v.properties || v.$ref || v.items) && <SchemaView s={v.$ref || v.properties ? v : v.items} doc={doc} depth={depth + 1} />}
          </div>
        ))}
      </div>
    );
  }
  return <span className="text-muted">{s.type}{s.format ? ` (${s.format})` : ""}</span>;
}

export default function OpenApi({ preset }: ToolProps) {
  const mode = (preset?.mode as string) ?? "view";
  const [text, setText] = usePref("openapi:text", SAMPLE);
  const dtext = useDeferredValue(text);
  const [doc, setDoc] = useState<any>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    load(dtext).then((d) => { setDoc(d); setErr(""); }, (e) => { setDoc(null); setErr(String(e.message ?? e)); });
  }, [dtext]);

  const issues = useMemo(() => (doc ? validate(doc) : []), [doc]);
  const ts = useMemo(() => (doc && mode === "ts" ? genTs(doc) : ""), [doc, mode]);
  const ops = useMemo(() => {
    const list: { tag: string; m: string; p: string; op: any }[] = [];
    for (const [p, item] of Object.entries<any>(doc?.paths ?? {})) for (const m of METHODS) if (item?.[m]) list.push({ tag: item[m].tags?.[0] ?? "default", m, p, op: item[m] });
    return list;
  }, [doc]);
  const tags = Array.from(new Set(ops.map((o) => o.tag)));

  return (
    <div className="space-y-4">
      <FileDrop onFiles={async (f) => setText(await f[0].text())} accept=".yaml,.yml,.json" className="!p-3"><p className="text-[12.5px]">Drop openapi.yaml / swagger.json, or edit below</p></FileDrop>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Pane title="Spec (YAML or JSON)" bodyClassName="h-[640px] overflow-auto"><CodeEditor value={text} onChange={setText} lang="yaml" minHeight="640px" /></Pane>
        <div className="space-y-3">
          {err && <Status kind="error">{err}</Status>}
          {doc && mode === "validate" && (
            issues.length === 0 ? <Status kind="ok">No problems found.</Status> : (
              <>
                <Status kind={issues.some((i) => i.level === "error") ? "error" : "info"}>{issues.filter((i) => i.level === "error").length} errors · {issues.filter((i) => i.level === "warning").length} warnings</Status>
                {issues.map((i, k) => (
                  <div key={k} className="rounded-lg border border-border bg-surface p-2.5 text-[13px]">
                    <span className={clsx("mr-2 rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase", i.level === "error" ? "bg-bad/15 text-bad" : "bg-warn/15 text-warn")}>{i.level}</span>
                    <code className="font-mono text-[12px] text-muted">{i.path}</code>
                    <p className="mt-1">{i.msg}</p>
                  </div>
                ))}
              </>
            )
          )}
          {doc && mode === "ts" && (
            <Pane title="api.ts" actions={<><CopyButton text={ts} /><DownloadButton data={ts} filename="api.ts" /></>} bodyClassName="h-[600px] overflow-auto">
              <CodeEditor value={ts} readOnly lang="typescript" minHeight="600px" />
            </Pane>
          )}
          {doc && mode === "view" && (
            <>
              <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
                <h3 className="text-lg font-bold">{doc.info?.title} <span className="ml-1 rounded bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-muted">v{doc.info?.version}</span></h3>
                {doc.info?.description && <p className="mt-1 text-sm text-muted">{doc.info.description}</p>}
                {doc.servers?.map((s: any) => <code key={s.url} className="mt-2 block font-mono text-[12px] text-accent">{s.url}</code>)}
              </div>
              {tags.map((tag) => (
                <div key={tag}>
                  <h4 className="mb-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase">{tag}</h4>
                  <div className="space-y-1.5">
                    {ops.filter((o) => o.tag === tag).map((o) => {
                      const k = o.m + o.p;
                      const isOpen = open === k;
                      return (
                        <div key={k} className="overflow-hidden rounded-xl border border-border bg-surface">
                          <button onClick={() => setOpen(isOpen ? null : k)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2">
                            <span className={clsx("w-16 rounded px-1.5 py-0.5 text-center font-mono text-[11px] font-bold uppercase", MCOLOR[o.m] ?? "bg-surface-3")}>{o.m}</span>
                            <code className="font-mono text-[13px]">{o.p}</code>
                            <span className="truncate text-[12.5px] text-muted">{o.op.summary}</span>
                            <ChevronRight className={clsx("ml-auto h-4 w-4 text-faint transition-transform", isOpen && "rotate-90")} />
                          </button>
                          {isOpen && (
                            <div className="space-y-3 border-t border-border p-3 text-[12.5px]">
                              {o.op.description && <p className="text-muted">{o.op.description}</p>}
                              {[...(doc.paths[o.p].parameters ?? []), ...(o.op.parameters ?? [])].length > 0 && (
                                <div>
                                  <div className="mb-1 font-semibold">Parameters</div>
                                  {[...(doc.paths[o.p].parameters ?? []), ...(o.op.parameters ?? [])].map((x: any) => (x.$ref ? resolveRef(doc, x.$ref) : x)).map((x: any) => (
                                    <div key={x.name} className="flex gap-3 py-0.5"><code className="font-mono">{x.name}{x.required && <span className="text-bad">*</span>}</code><span className="text-faint">{x.in}</span><span className="text-muted">{x.schema?.type}{x.schema?.enum ? ` · ${x.schema.enum.join(" | ")}` : ""}{x.description ? ` · ${x.description}` : ""}</span></div>
                                  ))}
                                </div>
                              )}
                              {o.op.requestBody && (
                                <div><div className="mb-1 font-semibold">Request body</div><SchemaView s={Object.values<any>(o.op.requestBody.content ?? {})[0]?.schema} doc={doc} /></div>
                              )}
                              <div>
                                <div className="mb-1 font-semibold">Responses</div>
                                {Object.entries<any>(o.op.responses ?? {}).map(([code, r]) => (
                                  <div key={code} className="py-0.5"><span className={clsx("font-mono font-semibold", code.startsWith("2") ? "text-ok" : code.startsWith("4") || code.startsWith("5") ? "text-bad" : "text-muted")}>{code}</span> <span className="text-muted">{r.description}</span>{r.content && <SchemaView s={Object.values<any>(r.content)[0]?.schema} doc={doc} />}</div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
