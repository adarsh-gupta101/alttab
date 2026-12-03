"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Plus, Send, Trash2 } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, CopyButton, NumberInput, Pane, Select, Status, TextInput, Toggle } from "@/components/ui/kit";

interface Route {
  id: string;
  enabled: boolean;
  method: string;
  path: string;
  status: number;
  delay: number;
  contentType: string;
  body: string;
}

const DEFAULTS: Route[] = [
  { id: "1", enabled: true, method: "GET", path: "/users", status: 200, delay: 0, contentType: "application/json", body: '[\n  { "id": 1, "name": "Ada" },\n  { "id": 2, "name": "Alan" }\n]' },
  { id: "2", enabled: true, method: "GET", path: "/users/:id", status: 200, delay: 300, contentType: "application/json", body: '{\n  "id": "{{params.id}}",\n  "name": "User {{params.id}}",\n  "fetchedAt": "{{now}}"\n}' },
  { id: "3", enabled: true, method: "POST", path: "/users", status: 201, delay: 0, contentType: "application/json", body: '{\n  "id": "{{uuid}}",\n  "name": "{{body.name}}"\n}' },
  { id: "4", enabled: true, method: "GET", path: "/flaky", status: 503, delay: 1500, contentType: "application/json", body: '{ "error": "Service unavailable" }' },
];

export default function MockApi() {
  const [json, setJson] = usePref("mock:routes", JSON.stringify(DEFAULTS));
  const routes: Route[] = (() => {
    try {
      return JSON.parse(json);
    } catch {
      return DEFAULTS;
    }
  })();
  const setRoutes = (r: Route[]) => setJson(JSON.stringify(r));
  const [sel, setSel] = useState(routes[0]?.id ?? "");
  const [swState, setSwState] = useState<"unsupported" | "registering" | "ready" | "error">("registering");
  const [testMethod, setTestMethod] = useState("GET");
  const [testPath, setTestPath] = useState("/users/42");
  const [testBody, setTestBody] = useState('{ "name": "Grace" }');
  const [testRes, setTestRes] = useState<{ status: number; ms: number; body: string } | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return setSwState("unsupported");
    navigator.serviceWorker
      .register("/mock-sw.js", { scope: "/" })
      .then(() => navigator.serviceWorker.ready)
      .then(() => setSwState("ready"))
      .catch(() => setSwState("error"));
  }, []);

  useEffect(() => {
    if (swState !== "ready") return;
    navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "set-routes", routes }));
  }, [json, swState]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = routes.find((r) => r.id === sel);
  const update = (patch: Partial<Route>) => setRoutes(routes.map((r) => (r.id === sel ? { ...r, ...patch } : r)));

  async function test() {
    const t0 = performance.now();
    try {
      if (!navigator.serviceWorker.controller) {
        setTestRes({ status: 0, ms: 0, body: "The service worker isn't controlling this tab yet. Reload the page once and try again." });
        return;
      }
      const r = await fetch(`/__mock${testPath}`, { method: testMethod, body: ["GET", "HEAD"].includes(testMethod) ? undefined : testBody, headers: { "Content-Type": "application/json" } });
      const text = await r.text();
      let pretty = text;
      try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch {}
      setTestRes({ status: r.status, ms: Math.round(performance.now() - t0), body: pretty });
    } catch (e) {
      setTestRes({ status: 0, ms: 0, body: String(e) });
    }
  }

  const origin = typeof location !== "undefined" ? location.origin : "";
  const snippet = `// From any page on ${origin} (e.g. the HTML Live Editor or this tab's console):\nconst res = await fetch("/__mock/users/42");\nconsole.log(await res.json());`;

  return (
    <div className="space-y-4">
      {swState === "ready" && <Status kind="ok">Mock server running in a service worker. Requests to <code className="font-mono">{origin}/__mock/…</code> are answered locally.</Status>}
      {swState === "unsupported" && <Status kind="error">This browser doesn&apos;t support service workers (or they&apos;re disabled in private mode).</Status>}
      {swState === "error" && <Status kind="error">The service worker couldn&apos;t be registered.</Status>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
        <Pane title={`Routes (${routes.length})`} actions={<Button size="sm" variant="ghost" onClick={() => { const r: Route = { id: crypto.randomUUID(), enabled: true, method: "GET", path: "/new", status: 200, delay: 0, contentType: "application/json", body: "{}" }; setRoutes([...routes, r]); setSel(r.id); }}><Plus className="h-3.5 w-3.5" /> Add</Button>}>
          <ul>
            {routes.map((r) => (
              <li key={r.id}>
                <button onClick={() => setSel(r.id)} className={clsx("flex w-full items-center gap-2 border-b border-border px-3 py-2 text-left text-[13px] hover:bg-surface-2", r.id === sel && "bg-accent-soft", !r.enabled && "opacity-50")}>
                  <span className="w-14 font-mono text-[11px] font-bold">{r.method}</span>
                  <span className="flex-1 truncate font-mono">{r.path}</span>
                  <span className={clsx("font-mono text-[11px]", r.status < 300 ? "text-ok" : r.status < 500 ? "text-warn" : "text-bad")}>{r.status}</span>
                </button>
              </li>
            ))}
          </ul>
        </Pane>
        {cur && (
          <Pane title="Edit route" actions={<Button size="sm" variant="ghost" onClick={() => { setRoutes(routes.filter((r) => r.id !== sel)); setSel(routes[0]?.id ?? ""); }}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>}>
            <div className="space-y-3 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Select value={cur.method} onChange={(v) => update({ method: v })} options={["GET", "POST", "PUT", "PATCH", "DELETE", "ANY"].map((m) => [m, m] as [string, string])} />
                <TextInput value={cur.path} onChange={(e) => update({ path: e.target.value })} className="flex-1 font-mono" placeholder="/users/:id" />
                <NumberInput label="Status" value={cur.status} onChange={(v) => update({ status: v })} min={100} max={599} />
                <NumberInput label="Delay ms" value={cur.delay} onChange={(v) => update({ delay: v })} min={0} max={30000} />
                <Toggle checked={cur.enabled} onChange={(v) => update({ enabled: v })} label="Enabled" />
              </div>
              <TextInput value={cur.contentType} onChange={(e) => update({ contentType: e.target.value })} className="w-full font-mono" />
              <div className="overflow-hidden rounded-lg border border-border"><CodeEditor value={cur.body} onChange={(v) => update({ body: v })} lang="json" minHeight="200px" /></div>
              <p className="text-[12px] text-muted">Templates: <code className="font-mono">{"{{params.id}}"}</code> <code className="font-mono">{"{{query.page}}"}</code> <code className="font-mono">{"{{body.name}}"}</code> <code className="font-mono">{"{{now}}"}</code> <code className="font-mono">{"{{uuid}}"}</code> · path <code className="font-mono">*</code> matches anything after it.</p>
            </div>
          </Pane>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Try it">
          <div className="space-y-2 p-3">
            <div className="flex gap-2">
              <Select value={testMethod} onChange={setTestMethod} options={["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => [m, m] as [string, string])} />
              <TextInput value={testPath} onChange={(e) => setTestPath(e.target.value)} className="flex-1 font-mono" />
              <Button variant="primary" onClick={test} disabled={swState !== "ready"}><Send className="h-3.5 w-3.5" /> Send</Button>
            </div>
            {!["GET", "HEAD"].includes(testMethod) && <TextInput value={testBody} onChange={(e) => setTestBody(e.target.value)} className="w-full font-mono" />}
            {testRes && (
              <div className="rounded-lg border border-border">
                <div className="border-b border-border px-3 py-1.5 text-[12px]"><b className={testRes.status < 300 ? "text-ok" : "text-bad"}>{testRes.status || "—"}</b> · {testRes.ms} ms</div>
                <pre className="max-h-60 overflow-auto p-3 font-mono text-[12px]">{testRes.body}</pre>
              </div>
            )}
          </div>
        </Pane>
        <Pane title="Use from your code" actions={<CopyButton text={snippet} />}><pre className="overflow-x-auto p-3.5 font-mono text-[12px]">{snippet}</pre></Pane>
      </div>
    </div>
  );
}
