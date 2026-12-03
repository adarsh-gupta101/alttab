"use client";

import { useCallback, useDeferredValue, useEffect, useState } from "react";
import type { ToolProps } from "..";
import { parseJson } from "@/lib/json";
import { usePref } from "@/lib/storage";
import { CodeEditor, Pane, Select, Status, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "required": ["id", "email", "roles"],
  "properties": {
    "id": { "type": "integer", "minimum": 1 },
    "email": { "type": "string", "format": "email" },
    "age": { "type": "integer", "minimum": 0, "maximum": 150 },
    "roles": { "type": "array", "items": { "enum": ["admin", "editor", "viewer"] }, "minItems": 1 }
  },
  "additionalProperties": false
}`;
const DATA = `{
  "id": 0,
  "email": "not-an-email",
  "age": 36,
  "roles": ["admin", "owner"],
  "nickname": "ada"
}`;

function Validate() {
  const [schema, setSchema] = usePref("schema:schema", SCHEMA);
  const [data, setData] = usePref("schema:data", DATA);
  const ds = useDeferredValue(schema);
  const dd = useDeferredValue(data);
  const [res, setRes] = useState<{ ok?: boolean; errors?: { path: string; msg: string }[]; fatal?: string }>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = parseJson(ds) as Record<string, unknown>;
        const d = parseJson(dd);
        const draft = String(s.$schema ?? "");
        const Ajv = draft.includes("2020-12") ? (await import("ajv/dist/2020")).default : draft.includes("2019-09") ? (await import("ajv/dist/2019")).default : (await import("ajv")).default;
        const addFormats = (await import("ajv-formats")).default;
        const ajv = new Ajv({ allErrors: true, strict: false });
        addFormats(ajv);
        const validate = ajv.compile(s);
        const ok = validate(d) as boolean;
        if (!cancelled)
          setRes({
            ok,
            errors: (validate.errors ?? []).map((e) => ({
              path: e.instancePath || "(root)",
              msg: e.keyword === "additionalProperties" ? `unexpected property “${(e.params as { additionalProperty: string }).additionalProperty}”` : e.keyword === "enum" ? `${e.message}: ${(e.params as { allowedValues: unknown[] }).allowedValues.join(", ")}` : e.message ?? e.keyword,
            })),
          });
      } catch (e) {
        if (!cancelled) setRes({ fatal: (e as Error).message });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ds, dd]);

  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="JSON Schema" bodyClassName="h-[420px] overflow-auto">
          <CodeEditor value={schema} onChange={setSchema} lang="json" minHeight="420px" />
        </Pane>
        <Pane title="JSON data" bodyClassName="h-[420px] overflow-auto">
          <CodeEditor value={data} onChange={setData} lang="json" minHeight="420px" />
        </Pane>
      </div>
      {res.fatal && <Status kind="error">{res.fatal}</Status>}
      {res.ok && <Status kind="ok">The data is valid against the schema.</Status>}
      {res.ok === false && (
        <Pane title={`${res.errors!.length} validation error${res.errors!.length > 1 ? "s" : ""}`} className="mt-4">
          <table className="w-full text-[13px]">
            <tbody>
              {res.errors!.map((e, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  <td className="w-48 px-3.5 py-2 font-mono text-[12.5px] text-accent">{e.path}</td>
                  <td className="px-3.5 py-2 text-bad">{e.msg}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Pane>
      )}
    </div>
  );
}

/* ───────── Schema generation ───────── */
type S = Record<string, unknown>;
function infer(values: unknown[], opts: { required: boolean; formats: boolean; examples: boolean }): S {
  const types = new Set(values.map((v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v)));
  if (types.has("integer") && types.has("number")) types.delete("integer");
  const schemas: S[] = [];
  for (const t of types) {
    const of = values.filter((v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (t === "number" || Number.isInteger(v) ? t : "number") : typeof v) === t || (t === "number" && typeof v === "number"));
    if (t === "object") {
      const objs = of as Record<string, unknown>[];
      const keys = Array.from(new Set(objs.flatMap((o) => Object.keys(o))));
      const props: S = {};
      for (const k of keys) props[k] = infer(objs.filter((o) => k in o).map((o) => o[k]), opts);
      const s: S = { type: "object", properties: props };
      if (opts.required) {
        const req = keys.filter((k) => objs.every((o) => k in o));
        if (req.length) s.required = req;
      }
      schemas.push(s);
    } else if (t === "array") {
      const items = (of as unknown[][]).flat();
      schemas.push(items.length ? { type: "array", items: infer(items, opts) } : { type: "array" });
    } else if (t === "string") {
      const s: S = { type: "string" };
      if (opts.formats) {
        const strs = of as string[];
        const fmt = (re: RegExp) => strs.every((x) => re.test(x));
        if (fmt(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)) s.format = "date-time";
        else if (fmt(/^\d{4}-\d{2}-\d{2}$/)) s.format = "date";
        else if (fmt(/^[^@\s]+@[^@\s]+\.[^@\s]+$/)) s.format = "email";
        else if (fmt(/^https?:\/\//)) s.format = "uri";
        else if (fmt(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) s.format = "uuid";
        else if (fmt(/^(\d{1,3}\.){3}\d{1,3}$/)) s.format = "ipv4";
      }
      if (opts.examples) s.examples = [of[0]];
      schemas.push(s);
    } else {
      const s: S = { type: t };
      if (opts.examples && t !== "null") s.examples = [of[0]];
      schemas.push(s);
    }
  }
  if (schemas.length === 1) return schemas[0];
  if (schemas.every((s) => Object.keys(s).length === 1)) return { type: schemas.map((s) => s.type) };
  return { anyOf: schemas };
}

function Generate() {
  const [draft, setDraft] = useState("https://json-schema.org/draft/2020-12/schema");
  const [required, setRequired] = useState(true);
  const [formats, setFormats] = useState(true);
  const [examples, setExamples] = useState(false);
  const [strict, setStrict] = useState(false);
  const run = useCallback(
    (input: string) => {
      const data = parseJson(input);
      const schema = infer([data], { required, formats, examples });
      if (strict) {
        const walk = (s: S) => {
          if (s.type === "object") s.additionalProperties = false;
          Object.values((s.properties as S) ?? {}).forEach((x) => walk(x as S));
          if (s.items) walk(s.items as S);
          ((s.anyOf as S[]) ?? []).forEach(walk);
        };
        walk(schema);
      }
      return { output: JSON.stringify({ $schema: draft, ...schema }, null, 2) };
    },
    [draft, required, formats, examples, strict],
  );
  return (
    <Transform
      id="schema-gen"
      sample={DATA.replace('"id": 0', '"id": 42').replace("not-an-email", "ada@example.com").replace(', "owner"', "").replace('"nickname": "ada"', '"createdAt": "2026-12-02T09:30:00Z"')}
      run={run}
      inputLang="json"
      outputLang="json"
      inputTitle="Sample JSON"
      outputTitle="JSON Schema"
      downloadName="schema.json"
      options={
        <>
          <Select value={draft} onChange={setDraft} options={[["https://json-schema.org/draft/2020-12/schema", "Draft 2020-12"], ["https://json-schema.org/draft/2019-09/schema", "Draft 2019-09"], ["http://json-schema.org/draft-07/schema#", "Draft 7"]]} />
          <Toggle checked={required} onChange={setRequired} label="Required fields" />
          <Toggle checked={formats} onChange={setFormats} label="Detect formats" />
          <Toggle checked={strict} onChange={setStrict} label="No extra properties" />
          <Toggle checked={examples} onChange={setExamples} label="Examples" />
        </>
      }
    />
  );
}

export default function JsonSchema({ preset }: ToolProps) {
  return preset?.mode === "generate" ? <Generate /> : <Validate />;
}
