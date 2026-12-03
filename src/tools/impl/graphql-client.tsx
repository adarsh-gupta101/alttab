"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { usePref } from "@/lib/storage";
import { ROUTE_HELP, ROUTE_OPTIONS, sendHttp, type Route } from "@/lib/httpSend";
import { Button, CodeEditor, CopyButton, Pane, Segmented, Status, TextInput } from "@/components/ui/kit";

const QUERY = `query Country($code: ID!) {
  country(code: $code) {
    name
    native
    capital
    emoji
    currency
    languages { code name }
  }
}`;

export default function GraphqlClient() {
  const [endpoint, setEndpoint] = usePref("gql:endpoint", "https://countries.trevorblades.com/");
  const [query, setQuery] = usePref("gql:query", QUERY);
  const [vars, setVars] = usePref("gql:vars", '{\n  "code": "IN"\n}');
  const [headers, setHeaders] = usePref("gql:headers", "{}");
  const [res, setRes] = useState<{ body: string; ms: number; status: number } | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [schema, setSchema] = useState<string[] | null>(null);
  const [route, setRoute] = usePref<Route>("gql:route", "auto");

  async function post(body: object) {
    const h = { "Content-Type": "application/json", Accept: "application/json", ...(JSON.parse(headers || "{}") as Record<string, string>) };
    const r = await sendHttp({ url: endpoint, method: "POST", headers: new Headers(h), body: JSON.stringify(body) }, route);
    const text = new TextDecoder().decode(r.body);
    try {
      return { r, json: JSON.parse(text) };
    } catch {
      throw new Error(`HTTP ${r.status}: the endpoint didn't return JSON${text.trim() ? ` (${text.trim().slice(0, 120)}…)` : ""}`);
    }
  }

  async function run() {
    setErr("");
    setLoading(true);
    const t0 = performance.now();
    try {
      let variables = {};
      if (vars.trim()) variables = JSON.parse(vars);
      const op = query.match(/^\s*(?:query|mutation|subscription)\s+(\w+)/m)?.[1];
      const { r, json } = await post({ query, variables, ...(op ? { operationName: op } : {}) });
      setRes({ body: JSON.stringify(json, null, 2), ms: Math.round(performance.now() - t0), status: r.status });
    } catch (e) {
      setErr(route === "direct" ? `${(e as Error).message}. If the endpoint is up, it probably doesn't allow browser requests (CORS). Switch "Send via" to Auto or Proxy.` : (e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function introspect() {
    setErr("");
    try {
      const { json } = await post({ query: "{ __schema { queryType { name } types { name kind fields { name type { name kind ofType { name kind } } } } } }" });
      const q = json.data.__schema.queryType.name;
      const root = json.data.__schema.types.find((t: { name: string }) => t.name === q);
      setSchema(root.fields.map((f: { name: string; type: { name?: string; ofType?: { name: string } } }) => `${f.name}: ${f.type.name ?? f.type.ofType?.name ?? "?"}`));
    } catch (e) {
      setErr("Introspection failed: " + (e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <TextInput value={endpoint} onChange={(e) => setEndpoint(e.target.value)} className="!h-[34px] flex-1 font-mono" placeholder="https://api.example.com/graphql" />
        <Button onClick={introspect}>Schema</Button>
        <Button variant="primary" onClick={run} disabled={loading}><Play className="h-4 w-4" /> {loading ? "Running…" : "Run"}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
        <span className="font-medium text-fg">Send via</span>
        <Segmented size="sm" value={route} onChange={setRoute} options={ROUTE_OPTIONS} />
        <span>{ROUTE_HELP[route]}</span>
      </div>
      {err && <Status kind="error">{err}</Status>}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <Pane title="Query" bodyClassName="h-[300px] overflow-auto"><CodeEditor value={query} onChange={setQuery} minHeight="300px" /></Pane>
          <div className="grid grid-cols-2 gap-3">
            <Pane title="Variables (JSON)" bodyClassName="h-[140px] overflow-auto"><CodeEditor value={vars} onChange={setVars} lang="json" minHeight="140px" lineNumbers={false} /></Pane>
            <Pane title="Headers (JSON)" bodyClassName="h-[140px] overflow-auto"><CodeEditor value={headers} onChange={setHeaders} lang="json" minHeight="140px" lineNumbers={false} /></Pane>
          </div>
          {schema && (
            <Pane title={`Root query fields (${schema.length})`} bodyClassName="max-h-60 overflow-auto">
              <ul className="p-2 font-mono text-[12px]">{schema.map((s) => <li key={s} className="px-1.5 py-0.5">{s}</li>)}</ul>
            </Pane>
          )}
        </div>
        <Pane title={res ? `Response · ${res.status} · ${res.ms} ms` : "Response"} actions={res && <CopyButton text={res.body} />} bodyClassName="h-[500px] overflow-auto">
          <CodeEditor value={res?.body ?? ""} readOnly lang="json" minHeight="500px" />
        </Pane>
      </div>
      <p className="text-xs text-faint">Requests go straight from your browser to the endpoint. The sample uses a public demo API.</p>
    </div>
  );
}
