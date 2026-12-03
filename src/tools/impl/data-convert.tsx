"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { flatten, parseJson, unflatten } from "@/lib/json";
import { buildModel, pascal, type TNode } from "@/lib/jsonTypes";
import { setPref } from "@/lib/storage";
import { Select, TextInput, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";
import type { Lang } from "@/components/ui/Editor";

type F = "json" | "xml" | "toml" | "yaml" | "csv" | "tsv" | "markdown" | "env" | "properties" | "ini" | "plist" | "jsonl" | "graphql";

const SAMPLES: Partial<Record<F, string>> = {
  json: `{
  "app": { "name": "alttab", "port": 8080, "debug": false },
  "database": { "url": "postgres://localhost/app", "pool": 10 },
  "features": ["search", "favorites"],
  "owners": [{ "name": "Ada", "email": "ada@example.com" }, { "name": "Alan", "email": "alan@example.com" }]
}`,
  xml: `<?xml version="1.0" encoding="UTF-8"?>
<catalog>
  <book id="bk101" available="true">
    <author>Gambardella, Matthew</author>
    <title>XML Developer's Guide</title>
    <price currency="USD">44.95</price>
  </book>
  <book id="bk102" available="false">
    <author>Ralls, Kim</author>
    <title>Midnight Rain</title>
    <price currency="USD">5.95</price>
  </book>
</catalog>`,
  toml: `title = "alttab"

[server]
host = "0.0.0.0"
port = 8080

[database]
url = "postgres://localhost/app"
pool = 10

[[owners]]
name = "Ada"
email = "ada@example.com"`,
  yaml: `app:
  name: alttab
  port: 8080
  debug: false
spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/app
    username: app
features: [search, favorites]`,
  csv: `id,name,email,active\n1,Ada Lovelace,ada@example.com,true\n2,"Turing, Alan",alan@example.com,false\n3,Grace Hopper,grace@example.com,true`,
  tsv: `id\tname\temail\n1\tAda Lovelace\tada@example.com\n2\tAlan Turing\talan@example.com`,
  env: `# App settings\nAPP_NAME=alttab\nPORT=8080\nDEBUG=false\nDATABASE_URL="postgres://user:pa ss@localhost/app"\nexport API_KEY='abc123'\nEMPTY=\n`,
  properties: `server.port=8080\nserver.servlet.context-path=/api\nspring.datasource.url=jdbc:postgresql://localhost:5432/app\nspring.datasource.username=app\nspring.jpa.show-sql=true\nlogging.level.root=INFO\napp.allowed-origins[0]=https://example.com\napp.allowed-origins[1]=https://admin.example.com`,
  ini: `; global\nname = alttab\n\n[server]\nhost = 0.0.0.0\nport = 8080\n\n[database]\nurl = postgres://localhost/app\npool = 10`,
  plist: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>MyApp</string>
  <key>CFBundleVersion</key><string>1.4.2</string>
  <key>LSRequiresIPhoneOS</key><true/>
  <key>UIRequiredDeviceCapabilities</key>
  <array><string>armv7</string><string>metal</string></array>
  <key>BuildNumber</key><integer>42</integer>
</dict>
</plist>`,
  jsonl: `{"id":1,"event":"signup","user":"ada"}\n{"id":2,"event":"login","user":"ada"}\n{"id":3,"event":"purchase","user":"alan","amount":42.5}`,
};

const EDITOR: Partial<Record<F, Lang>> = { json: "json", xml: "xml", yaml: "yaml", plist: "xml", jsonl: "json", markdown: "markdown" };
const EXT: Record<F, string> = { json: "json", xml: "xml", toml: "toml", yaml: "yaml", csv: "csv", tsv: "tsv", markdown: "md", env: "env", properties: "properties", ini: "ini", plist: "plist", jsonl: "jsonl", graphql: "graphql" };

/* ───── parsers ───── */
function parseEnv(s: string) {
  const out: Record<string, string> = {};
  for (const raw of s.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.replace(/^export\s+/, "").match(/^([\w.-]+)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2];
    if (/^"/.test(v)) v = v.replace(/^"((?:[^"\\]|\\.)*)".*$/, "$1").replace(/\\n/g, "\n").replace(/\\"/g, '"');
    else if (/^'/.test(v)) v = v.replace(/^'([^']*)'.*$/, "$1");
    else v = v.replace(/\s+#.*$/, "").trim();
    out[m[1]] = v;
  }
  return out;
}

function parseProperties(s: string) {
  const out: Record<string, string> = {};
  const lines = s.replace(/\\\r?\n\s*/g, "").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("!")) continue;
    const m = line.match(/^((?:\\.|[^=:\s])+)\s*[=:\s]\s*(.*)$/);
    if (!m) continue;
    out[m[1].replace(/\\(.)/g, "$1")] = m[2].replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\(.)/g, "$1");
  }
  return out;
}

/** "a.b[0]=x" → nested objects/arrays. */
function nestDotted(flat: Record<string, unknown>) {
  const normalized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) normalized[k.replace(/\[(\d+)\]/g, ".$1")] = coerce(v);
  return unflatten(normalized);
}

function coerce(v: unknown) {
  if (typeof v !== "string") return v;
  if (/^(true|false)$/i.test(v)) return v.toLowerCase() === "true";
  if (/^-?\d+(\.\d+)?$/.test(v) && !/^0\d/.test(v) && v.length < 16) return Number(v);
  return v;
}

function parsePlist(s: string): unknown {
  const doc = new DOMParser().parseFromString(s, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("Invalid plist XML: " + doc.querySelector("parsererror")!.textContent?.slice(0, 160));
  const node = (el: Element): unknown => {
    switch (el.tagName) {
      case "dict": {
        const o: Record<string, unknown> = {};
        const kids = Array.from(el.children);
        for (let i = 0; i < kids.length; i += 2) o[kids[i].textContent ?? ""] = kids[i + 1] ? node(kids[i + 1]) : null;
        return o;
      }
      case "array": return Array.from(el.children).map(node);
      case "string": case "date": case "data": return el.textContent ?? "";
      case "integer": return parseInt(el.textContent ?? "0", 10);
      case "real": return parseFloat(el.textContent ?? "0");
      case "true": return true;
      case "false": return false;
      default: return el.textContent;
    }
  };
  const root = doc.documentElement.tagName === "plist" ? doc.documentElement.firstElementChild : doc.documentElement;
  if (!root) throw new Error("Empty plist.");
  return node(root);
}

async function parse(f: F, s: string, o: { typed: boolean }): Promise<unknown> {
  switch (f) {
    case "json": return parseJson(s);
    case "jsonl": return s.split(/\r?\n/).filter((l) => l.trim()).map((l, i) => {
      try { return JSON.parse(l); } catch (e) { throw new Error(`Line ${i + 1}: ${(e as Error).message}`); }
    });
    case "yaml": { const y = await import("js-yaml"); return y.load(s); }
    case "toml": { const { parse: p } = await import("smol-toml"); return p(s); }
    case "xml": {
      const { XMLParser, XMLValidator } = await import("fast-xml-parser");
      const v = XMLValidator.validate(s);
      if (v !== true) throw new Error(`Line ${v.err.line}: ${v.err.msg}`);
      return new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", textNodeName: "#text", parseAttributeValue: o.typed, parseTagValue: o.typed, ignoreDeclaration: true }).parse(s);
    }
    case "csv": case "tsv": {
      const Papa = (await import("papaparse")).default;
      const r = Papa.parse(s.trim(), { header: true, dynamicTyping: o.typed, skipEmptyLines: true, delimiter: f === "tsv" ? "\t" : "" });
      if (r.errors.length) throw new Error(`Row ${(r.errors[0].row ?? 0) + 2}: ${r.errors[0].message}`);
      return r.data;
    }
    case "env": { const e = parseEnv(s); return o.typed ? Object.fromEntries(Object.entries(e).map(([k, v]) => [k, coerce(v)])) : e; }
    case "properties": return nestDotted(parseProperties(s));
    case "ini": { const ini = await import("ini"); const r = ini.parse(s); return o.typed ? JSON.parse(JSON.stringify(r), (_k, v) => coerce(v)) : r; }
    case "plist": return parsePlist(s);
    default: throw new Error(`Can't read ${f}`);
  }
}

/* ───── serializers ───── */
function toRows(data: unknown): Record<string, unknown>[] {
  const arr = Array.isArray(data) ? data : data && typeof data === "object" ? (Object.values(data).find(Array.isArray) as unknown[] | undefined) ?? [data] : [{ value: data }];
  return arr.map((r) => (r && typeof r === "object" ? flatten(r) : { value: r }));
}

function mdTable(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const cell = (v: unknown) => (v === undefined || v === null ? "" : String(v)).replace(/\|/g, "\\|").replace(/\n/g, "<br>");
  const w = cols.map((c) => Math.max(3, c.length, ...rows.map((r) => cell(r[c]).length)));
  const line = (vals: string[]) => "| " + vals.map((v, i) => v.padEnd(w[i])).join(" | ") + " |";
  return [line(cols), "| " + w.map((n) => "-".repeat(n)).join(" | ") + " |", ...rows.map((r) => line(cols.map((c) => cell(r[c]))))].join("\n") + "\n";
}

function toGraphql(data: unknown, root: string) {
  const { objs } = buildModel(data, root);
  const t = (n: TNode): string => {
    if (n.object) return n.object.name;
    if (n.array) return `[${n.array.object || n.array.prims.size ? t(n.array) : "String"}]`;
    const p = [...n.prims].filter((x) => x !== "null");
    if (p.includes("number")) return "Float";
    if (p[0] === "integer") return "Int";
    if (p[0] === "boolean") return "Boolean";
    return "String";
  };
  return objs
    .map((o) => `type ${o.name} {\n${[...o.fields.values()].map((f) => `  ${/^[_A-Za-z]\w*$/.test(f.key) ? f.key : f.key.replace(/\W/g, "_")}: ${t(f.node)}${f.count === o.samples && !f.node.prims.has("null") ? "!" : ""}`).join("\n")}\n}`)
    .join("\n\n") + "\n";
}

async function serialize(f: F, data: unknown, o: { indent: number; root: string; envPrefix: string }): Promise<string> {
  switch (f) {
    case "json": return JSON.stringify(data, null, o.indent);
    case "jsonl": return (Array.isArray(data) ? data : [data]).map((x) => JSON.stringify(x)).join("\n") + "\n";
    case "yaml": { const y = await import("js-yaml"); return y.dump(data, { indent: o.indent, lineWidth: 120, noRefs: true }); }
    case "toml": {
      const { stringify } = await import("smol-toml");
      if (!data || typeof data !== "object" || Array.isArray(data)) return stringify({ [o.root || "items"]: data } as never);
      return stringify(JSON.parse(JSON.stringify(data, (_k, v) => (v === null ? undefined : v))));
    }
    case "xml": {
      const { XMLBuilder } = await import("fast-xml-parser");
      const b = new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: "@", textNodeName: "#text", format: true, indentBy: " ".repeat(o.indent), suppressEmptyNode: true });
      const wrap = (v: unknown): unknown => (Array.isArray(v) ? { item: v.map(wrap) } : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k.replace(/^[^A-Za-z_@#]|[^\w.@#-]/g, "_"), Array.isArray(x) ? x.map(wrap) : wrap(x)])) : v);
      return `<?xml version="1.0" encoding="UTF-8"?>\n` + b.build({ [o.root || "root"]: wrap(data) });
    }
    case "csv": case "tsv": {
      const Papa = (await import("papaparse")).default;
      return Papa.unparse(toRows(data), { delimiter: f === "tsv" ? "\t" : "," });
    }
    case "markdown": return mdTable(toRows(data));
    case "env": {
      const flat = flatten(data);
      return Object.entries(flat).map(([k, v]) => {
        const key = (o.envPrefix + k).replace(/[^A-Za-z0-9]+/g, "_").replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase();
        const s = v === null || v === undefined ? "" : String(v);
        return `${key}=${/[\s#"'$\\]/.test(s) ? JSON.stringify(s) : s}`;
      }).join("\n") + "\n";
    }
    case "properties": {
      const flat = flatten(data);
      return Object.entries(flat).map(([k, v]) => `${k.replace(/\.(\d+)(?=\.|$)/g, "[$1]")}=${v ?? ""}`).join("\n") + "\n";
    }
    case "ini": { const ini = await import("ini"); return ini.stringify(data as never, { whitespace: true }); }
    case "graphql": return toGraphql(data, o.root || "Root");
    default: throw new Error(`Can't write ${f}`);
  }
}

export default function DataConvert({ preset }: ToolProps) {
  const [pair, setPair] = useState<[F, F]>([(preset?.from as F) ?? "json", (preset?.to as F) ?? "yaml"]);
  const [from, to] = pair;
  const [indent, setIndent] = useState(2);
  const [typed, setTyped] = useState(true);
  const [root, setRoot] = useState(to === "graphql" ? "Root" : "root");
  const [envPrefix, setEnvPrefix] = useState("");

  const run = useCallback(
    async (input: string) => {
      if ((from === "csv" && to === "tsv") || (from === "tsv" && to === "csv")) {
        const Papa = (await import("papaparse")).default;
        const r = Papa.parse<string[]>(input.trim(), { delimiter: from === "tsv" ? "\t" : "" });
        return { output: Papa.unparse(r.data, { delimiter: to === "tsv" ? "\t" : "," }), note: { kind: "ok" as const, text: `${r.data.length} rows` } };
      }
      const data = await parse(from, input, { typed });
      const output = await serialize(to, data, { indent, root, envPrefix });
      return { output };
    },
    [from, to, indent, typed, root, envPrefix],
  );

  const reversible = !["markdown", "graphql"].includes(to) && !["plist"].includes(from);
  return (
    <Transform
      key={from + to}
      id={`dc:${from}-${to}`}
      sample={SAMPLES[from] ?? ""}
      run={run}
      inputLang={EDITOR[from] ?? "text"}
      outputLang={EDITOR[to] ?? "text"}
      inputTitle={from.toUpperCase()}
      outputTitle={to.toUpperCase()}
      downloadName={to === "env" ? ".env" : `converted.${EXT[to]}`}
      onSwap={
        reversible
          ? (out) => {
              setPref(`input:dc:${to}-${from}`, out);
              setPair([to, from]);
            }
          : undefined
      }
      options={
        <>
          {["json", "yaml", "xml"].includes(to) && <Select label="Indent" value={indent} onChange={setIndent} options={[[2, "2"], [4, "4"]]} />}
          {["xml", "csv", "tsv", "env", "ini"].includes(from) && <Toggle checked={typed} onChange={setTyped} label="Detect numbers & booleans" />}
          {(to === "xml" || to === "graphql" || (to === "toml" && from !== "json")) && (
            <label className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-muted">{to === "graphql" ? "Root type" : "Root element"}</span>
              <TextInput value={root} onChange={(e) => setRoot(to === "graphql" ? pascal(e.target.value) : e.target.value)} className="w-28" />
            </label>
          )}
          {to === "env" && (
            <label className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-muted">Key prefix</span>
              <TextInput value={envPrefix} onChange={(e) => setEnvPrefix(e.target.value)} placeholder="APP_" className="w-24" />
            </label>
          )}
        </>
      }
    />
  );
}
