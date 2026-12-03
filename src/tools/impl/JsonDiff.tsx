"use client";

import { useDeferredValue, useMemo, useState } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { parseJson } from "@/lib/json";
import { load as yamlLoad } from "js-yaml";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { ToolProps } from "..";
import { CodeEditor, CopyButton, Pane, Status, TextInput, Toggle, Toolbar } from "@/components/ui/kit";

const A = `{
  "id": 42,
  "name": "Ada",
  "roles": ["admin", "editor"],
  "settings": { "theme": "dark", "notifications": true },
  "updatedAt": "2026-11-30T10:00:00Z"
}`;
const B = `{
  "name": "Ada Lovelace",
  "id": 42,
  "roles": ["editor", "admin", "billing"],
  "settings": { "notifications": false, "theme": "dark", "language": "en" },
  "updatedAt": "2026-12-02T09:30:00Z"
}`;

interface Diff {
  path: string;
  type: "added" | "removed" | "changed" | "type";
  a?: unknown;
  b?: unknown;
}

const stable = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => p.localeCompare(q))) : x));
const kind = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
const key = (path: string, k: string | number) => (typeof k === "number" ? `${path}[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? (path ? `${path}.${k}` : k) : `${path}["${k}"]`);

function compare(a: unknown, b: unknown, path: string, opts: { ignoreArrayOrder: boolean; ignore: Set<string>; numericTolerance: boolean }, out: Diff[]) {
  if (kind(a) !== kind(b)) {
    out.push({ path: path || "(root)", type: "type", a, b });
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (opts.ignoreArrayOrder) {
      const as = a.map(stable);
      const bs = b.map(stable);
      const bCount = new Map<string, number>();
      bs.forEach((s) => bCount.set(s, (bCount.get(s) ?? 0) + 1));
      const aCount = new Map<string, number>();
      as.forEach((s) => aCount.set(s, (aCount.get(s) ?? 0) + 1));
      a.forEach((v, i) => {
        const s = as[i];
        if ((bCount.get(s) ?? 0) > 0) bCount.set(s, bCount.get(s)! - 1);
        else out.push({ path: `${path}[${i}]`, type: "removed", a: v });
      });
      b.forEach((v, i) => {
        const s = bs[i];
        if ((aCount.get(s) ?? 0) > 0) aCount.set(s, aCount.get(s)! - 1);
        else out.push({ path: `${path}[${i}]`, type: "added", b: v });
      });
      return;
    }
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (i >= a.length) out.push({ path: key(path, i), type: "added", b: b[i] });
      else if (i >= b.length) out.push({ path: key(path, i), type: "removed", a: a[i] });
      else compare(a[i], b[i], key(path, i), opts, out);
    }
    return;
  }
  if (a && typeof a === "object" && b && typeof b === "object") {
    const ao = a as Record<string, unknown>;
    const bo = b as Record<string, unknown>;
    const keys = Array.from(new Set([...Object.keys(ao), ...Object.keys(bo)]));
    for (const k of keys) {
      const p = key(path, k);
      if (opts.ignore.has(k) || opts.ignore.has(p)) continue;
      if (!(k in bo)) out.push({ path: p, type: "removed", a: ao[k] });
      else if (!(k in ao)) out.push({ path: p, type: "added", b: bo[k] });
      else compare(ao[k], bo[k], p, opts, out);
    }
    return;
  }
  if (a !== b) {
    if (opts.numericTolerance && typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 1e-9) return;
    out.push({ path: path || "(root)", type: "changed", a, b });
  }
}

const show = (v: unknown) => (v === undefined ? "" : JSON.stringify(v));

const YA = `server:
  host: 0.0.0.0
  port: 8080
features: [search, export]
database:
  pool: 10
  url: postgres://localhost/app
`;
const YB = `database:
  url: postgres://db.internal/app
  pool: 20
server:
  port: 8080
  host: 0.0.0.0
  tls: true
features: [export, search, sharing]
`;
const XA = `<config version="1">
  <server host="0.0.0.0" port="8080"/>
  <feature>search</feature>
  <feature>export</feature>
</config>`;
const XB = `<config version="2">
  <feature>export</feature>
  <feature>search</feature>
  <server port="9090" host="0.0.0.0"/>
</config>`;

function parseAs(fmt: string, text: string): unknown {
  if (fmt === "yaml") return yamlLoad(text);
  if (fmt === "xml") {
    const v = XMLValidator.validate(text);
    if (v !== true) throw new Error(`Line ${v.err.line}: ${v.err.msg}`);
    return new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", parseAttributeValue: true }).parse(text);
  }
  return parseJson(text);
}

export default function JsonDiff({ preset }: ToolProps) {
  const fmt = (preset?.format as string) ?? "json";
  const [a, setA] = usePref(`${fmt}diff:a`, fmt === "yaml" ? YA : fmt === "xml" ? XA : A);
  const [b, setB] = usePref(`${fmt}diff:b`, fmt === "yaml" ? YB : fmt === "xml" ? XB : B);
  const [ignoreArrayOrder, setIAO] = useState(true);
  const [numericTolerance, setNT] = useState(false);
  const [ignore, setIgnore] = useState(fmt === "json" ? "updatedAt" : "");
  const da = useDeferredValue(a);
  const db = useDeferredValue(b);

  const res = useMemo(() => {
    let pa: unknown, pb: unknown;
    try {
      pa = parseAs(fmt, da);
    } catch (e) {
      return { error: "Left: " + (e as Error).message };
    }
    try {
      pb = parseAs(fmt, db);
    } catch (e) {
      return { error: "Right: " + (e as Error).message };
    }
    const out: Diff[] = [];
    compare(pa, pb, "", { ignoreArrayOrder, numericTolerance, ignore: new Set(ignore.split(",").map((s) => s.trim()).filter(Boolean)) }, out);
    return { diffs: out };
  }, [da, db, ignoreArrayOrder, numericTolerance, ignore, fmt]);

  const summary = res.diffs ? { added: res.diffs.filter((d) => d.type === "added").length, removed: res.diffs.filter((d) => d.type === "removed").length, changed: res.diffs.filter((d) => d.type === "changed" || d.type === "type").length } : null;
  const report = res.diffs?.map((d) => `${d.type.toUpperCase().padEnd(8)} ${d.path}${d.type === "added" ? ` = ${show(d.b)}` : d.type === "removed" ? ` (was ${show(d.a)})` : `: ${show(d.a)} → ${show(d.b)}`}`).join("\n") ?? "";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title={`Left ${fmt.toUpperCase()}`} bodyClassName="h-[300px] overflow-auto">
          <CodeEditor value={a} onChange={setA} lang={fmt === "xml" ? "xml" : fmt === "yaml" ? "yaml" : "json"} minHeight="300px" />
        </Pane>
        <Pane title={`Right ${fmt.toUpperCase()}`} bodyClassName="h-[300px] overflow-auto">
          <CodeEditor value={b} onChange={setB} lang={fmt === "xml" ? "xml" : fmt === "yaml" ? "yaml" : "json"} minHeight="300px" />
        </Pane>
      </div>
      <Toolbar className="!mb-0">
        <span className="rounded-md bg-surface-3 px-2 py-1 text-[12px] text-muted">Key order is always ignored</span>
        <Toggle checked={ignoreArrayOrder} onChange={setIAO} label="Ignore array order" />
        <Toggle checked={numericTolerance} onChange={setNT} label="Treat 1.0 = 1.00000000001" />
        <label className="flex items-center gap-2">
          <span className="text-[12px] font-medium text-muted">Ignore fields</span>
          <TextInput value={ignore} onChange={(e) => setIgnore(e.target.value)} placeholder="updatedAt, meta.etag" className="w-56 font-mono" />
        </label>
      </Toolbar>
      {res.error ? (
        <Status kind="error">{res.error}</Status>
      ) : res.diffs!.length === 0 ? (
        <Status kind="ok">The documents are equivalent with the current options.</Status>
      ) : (
        <Pane
          title={
            <span className="normal-case">
              <span className="text-ok">{summary!.added} added</span> · <span className="text-bad">{summary!.removed} removed</span> · <span className="text-warn">{summary!.changed} changed</span>
            </span>
          }
          actions={<CopyButton text={report} label="Copy report" />}
        >
          <table className="w-full text-[13px]">
            <tbody>
              {res.diffs!.map((d, i) => (
                <tr key={i} className="border-b border-border align-top last:border-0">
                  <td className="w-24 px-3.5 py-2">
                    <span className={clsx("rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase", d.type === "added" && "bg-ok/15 text-ok", d.type === "removed" && "bg-bad/15 text-bad", (d.type === "changed" || d.type === "type") && "bg-warn/15 text-warn")}>
                      {d.type === "type" ? "type" : d.type}
                    </span>
                  </td>
                  <td className="px-3.5 py-2 font-mono text-[12.5px] text-accent">{d.path}</td>
                  <td className="px-3.5 py-2 font-mono text-[12.5px] break-all">
                    {d.type !== "added" && <span className="rounded bg-bad/10 px-1 text-bad line-through decoration-bad/40">{show(d.a)}</span>}
                    {(d.type === "changed" || d.type === "type") && <span className="mx-2 text-faint">→</span>}
                    {d.type !== "removed" && <span className="rounded bg-ok/10 px-1 text-ok">{show(d.b)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Pane>
      )}
    </div>
  );
}
