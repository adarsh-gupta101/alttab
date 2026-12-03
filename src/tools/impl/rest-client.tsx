"use client";

import { useState } from "react";
import clsx from "clsx";
import { Plus, Send, Trash2 } from "lucide-react";
import { usePref } from "@/lib/storage";
import { ROUTE_HELP, ROUTE_OPTIONS, sendHttp, type HttpResult, type Route } from "@/lib/httpSend";
import { Button, CodeEditor, CopyButton, Pane, Segmented, Select, Status, TextInput } from "@/components/ui/kit";

type KV = { k: string; v: string; on: boolean };
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

export default function RestClient() {
  const [method, setMethod] = usePref("rest:method", "GET");
  const [url, setUrl] = usePref("rest:url", "https://jsonplaceholder.typicode.com/posts/1");
  const [headersJson, setHeadersJson] = usePref("rest:headers", JSON.stringify([{ k: "Accept", v: "application/json", on: true }]));
  const [body, setBody] = usePref("rest:body", '{\n  "title": "hello",\n  "userId": 1\n}');
  const [bodyType, setBodyType] = useState<"json" | "text" | "form" | "none">("json");
  const [auth, setAuth] = useState<"none" | "bearer" | "basic">("none");
  const [token, setToken] = useState("");
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [tab, setTab] = useState<"body" | "headers">("body");
  const [route, setRoute] = usePref<Route>("rest:route", "auto");
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<{ status: number; statusText: string; ms: number; size: number; headers: [string, string][]; body: string; type: string; via: HttpResult["via"]; truncated: boolean } | null>(null);
  const [err, setErr] = useState("");
  const headers: KV[] = (() => {
    try {
      return JSON.parse(headersJson);
    } catch {
      return [];
    }
  })();
  const setHeaders = (h: KV[]) => setHeadersJson(JSON.stringify(h));

  async function send() {
    setErr("");
    setRes(null);
    setLoading(true);
    const h = new Headers();
    headers.filter((x) => x.on && x.k).forEach((x) => h.set(x.k, x.v));
    if (auth === "bearer" && token) h.set("Authorization", `Bearer ${token}`);
    if (auth === "basic") h.set("Authorization", `Basic ${btoa(`${user}:${pass}`)}`);
    let payload: string | undefined;
    if (!["GET", "HEAD"].includes(method) && bodyType !== "none") {
      payload = body;
      if (bodyType === "json" && !h.has("Content-Type")) h.set("Content-Type", "application/json");
      if (bodyType === "form") {
        h.set("Content-Type", "application/x-www-form-urlencoded");
        try {
          payload = new URLSearchParams(JSON.parse(body)).toString();
        } catch {
          payload = body;
        }
      }
    }
    const t0 = performance.now();
    try {
      const r = await sendHttp({ url, method, headers: h, body: payload }, route);
      const text = new TextDecoder().decode(r.body);
      const type = r.headers.find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "";
      let pretty = text;
      if (/json/.test(type)) {
        try {
          pretty = JSON.stringify(JSON.parse(text), null, 2);
        } catch {}
      }
      setRes({ status: r.status, statusText: r.statusText, ms: Math.round(performance.now() - t0), size: r.body.byteLength, headers: r.headers, body: pretty, type, via: r.via, truncated: r.truncated });
    } catch (e) {
      const msg = (e as Error).message;
      setErr(
        route === "direct"
          ? `${msg}. The browser blocked the request before a response arrived. Usually the API doesn't allow browser requests (CORS). Switch "Send via" to Auto or Proxy to get around it. Mixed content (http:// from an https:// page) and an offline host also cause this.`
          : msg,
      );
    } finally {
      setLoading(false);
    }
  }

  const curl = [`curl -X ${method} '${url}'`, ...headers.filter((x) => x.on && x.k).map((x) => `  -H '${x.k}: ${x.v}'`), ...(auth === "bearer" && token ? [`  -H 'Authorization: Bearer ${token}'`] : []), ...(auth === "basic" ? [`  -u '${user}:${pass}'`] : []), ...(!["GET", "HEAD"].includes(method) && bodyType !== "none" ? [`  -d '${body.replace(/'/g, "'\\''")}'`] : [])].join(" \\\n");

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Select value={method} onChange={setMethod} options={METHODS.map((m) => [m, m] as [string, string])} />
        <TextInput value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} className="!h-[34px] flex-1 font-mono" placeholder="https://api.example.com/v1/…" />
        <Button variant="primary" onClick={send} disabled={loading || !url}><Send className="h-4 w-4" /> {loading ? "Sending…" : "Send"}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
        <span className="font-medium text-fg">Send via</span>
        <Segmented size="sm" value={route} onChange={setRoute} options={ROUTE_OPTIONS} />
        <span>{ROUTE_HELP[route]}</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <Pane title={<Segmented size="sm" value={tab} onChange={setTab} options={[["body", "Body"], ["headers", `Headers (${headers.filter((h) => h.on).length})`]]} />}>
            {tab === "body" ? (
              <>
                <div className="flex gap-2 border-b border-border px-3 py-2">
                  <Segmented size="sm" value={bodyType} onChange={setBodyType} options={[["json", "JSON"], ["text", "Text"], ["form", "Form (JSON object → urlencoded)"], ["none", "None"]]} />
                </div>
                {bodyType !== "none" && <CodeEditor value={body} onChange={setBody} lang={bodyType === "json" || bodyType === "form" ? "json" : "text"} minHeight="200px" />}
              </>
            ) : (
              <div className="space-y-1.5 p-3">
                {headers.map((x, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="checkbox" checked={x.on} onChange={(e) => setHeaders(headers.map((y, j) => (j === i ? { ...y, on: e.target.checked } : y)))} className="accent-[var(--accent)]" />
                    <TextInput value={x.k} onChange={(e) => setHeaders(headers.map((y, j) => (j === i ? { ...y, k: e.target.value } : y)))} placeholder="Header" className="w-28 font-mono sm:w-40" />
                    <TextInput value={x.v} onChange={(e) => setHeaders(headers.map((y, j) => (j === i ? { ...y, v: e.target.value } : y)))} placeholder="Value" className="flex-1 font-mono" />
                    <Button size="sm" variant="ghost" onClick={() => setHeaders(headers.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                ))}
                <Button size="sm" onClick={() => setHeaders([...headers, { k: "", v: "", on: true }])}><Plus className="h-3.5 w-3.5" /> Add header</Button>
              </div>
            )}
          </Pane>
          <Pane title="Auth">
            <div className="flex flex-wrap items-center gap-2 p-3">
              <Segmented size="sm" value={auth} onChange={setAuth} options={[["none", "None"], ["bearer", "Bearer token"], ["basic", "Basic"]]} />
              {auth === "bearer" && <TextInput value={token} onChange={(e) => setToken(e.target.value)} placeholder="token" className="flex-1 font-mono" />}
              {auth === "basic" && (<><TextInput value={user} onChange={(e) => setUser(e.target.value)} placeholder="username" className="w-32" /><TextInput value={pass} onChange={(e) => setPass(e.target.value)} placeholder="password" type="password" className="w-32" /></>)}
            </div>
          </Pane>
          <Pane title="As cURL" actions={<CopyButton text={curl} />}><pre className="overflow-x-auto p-3 font-mono text-[12px]">{curl}</pre></Pane>
        </div>
        <div className="space-y-3">
          {err && <Status kind="error">{err}</Status>}
          {res && (
            <>
              <div className="flex flex-wrap gap-4 rounded-xl border border-border bg-surface px-4 py-3 text-sm shadow-card">
                <span className={clsx("font-semibold", res.status < 300 ? "text-ok" : res.status < 400 ? "text-warn" : "text-bad")}>{res.status} {res.statusText}</span>
                <span className="text-muted">{res.ms} ms</span>
                <span className="text-muted">{res.size.toLocaleString()} B</span>
                <span className="truncate text-muted">{res.type}</span>
                <span className="ml-auto text-faint">{res.via === "proxy" ? "via alttab proxy" : "direct from browser"}</span>
              </div>
              {res.truncated && <Status kind="info">The response was larger than 10 MB; only the first 10 MB is shown.</Status>}
              <Pane title="Response body" actions={<CopyButton text={res.body} />} bodyClassName="max-h-[420px] overflow-auto">
                <CodeEditor value={res.body} readOnly lang={/json/.test(res.type) ? "json" : /html/.test(res.type) ? "html" : /xml/.test(res.type) ? "xml" : "text"} minHeight="200px" />
              </Pane>
              <Pane title={`Response headers (${res.headers.length})`}>
                <table className="w-full text-[12.5px]"><tbody>{res.headers.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-48 px-3.5 py-1.5 font-mono text-accent">{k}</td><td className="px-3.5 py-1.5 font-mono break-all">{v}</td></tr>)}</tbody></table>
                {res.via === "direct" && <p className="border-t border-border px-3.5 py-2 text-[11.5px] text-faint">Browsers only expose CORS-safelisted headers unless the server sends Access-Control-Expose-Headers. Send via Proxy to see all of them.</p>}
              </Pane>
            </>
          )}
          {!res && !err && <div className="grid h-60 place-items-center rounded-xl border border-dashed border-border text-sm text-muted">Send a request to see the response.</div>}
        </div>
      </div>
    </div>
  );
}
