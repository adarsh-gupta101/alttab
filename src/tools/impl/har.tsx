"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { CodeEditor, CopyButton, FileDrop, formatBytes, Pane, Segmented, Status, TextInput } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */

export default function Har() {
  const [har, setHar] = useState<any>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("");
  const [type, setType] = useState("all");
  const [sel, setSel] = useState<number | null>(null);
  const [tab, setTab] = useState<"headers" | "request" | "response" | "timing">("headers");

  async function load(f: File[]) {
    setErr("");
    try {
      const j = JSON.parse(await f[0].text());
      if (!j.log?.entries) throw new Error("No log.entries found. Export from DevTools → Network → Save all as HAR.");
      setHar(j);
      setName(f[0].name);
      setSel(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const entries: any[] = har?.log.entries ?? [];
  const t0 = entries.length ? Math.min(...entries.map((e) => new Date(e.startedDateTime).getTime())) : 0;
  const tEnd = entries.length ? Math.max(...entries.map((e) => new Date(e.startedDateTime).getTime() + e.time)) : 1;
  const kind = (e: any) => {
    const mt = e.response.content?.mimeType ?? "";
    if (e._resourceType) return e._resourceType;
    if (/json|xml/.test(mt)) return "fetch";
    if (/javascript/.test(mt)) return "script";
    if (/css/.test(mt)) return "stylesheet";
    if (/image/.test(mt)) return "image";
    if (/font/.test(mt)) return "font";
    if (/html/.test(mt)) return "document";
    return "other";
  };
  const shown = useMemo(() => entries.map((e, i) => ({ e, i })).filter(({ e }) => (type === "all" || kind(e) === type || (type === "fetch" && kind(e) === "xhr")) && (!filter || e.request.url.toLowerCase().includes(filter.toLowerCase()))), [entries, filter, type]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalSize = entries.reduce((n, e) => n + Math.max(0, e.response._transferSize ?? e.response.bodySize ?? 0), 0);
  const cur = sel !== null ? entries[sel] : null;
  const body = cur?.response.content?.text ? (cur.response.content.encoding === "base64" ? "(base64-encoded body)" : (() => { try { return JSON.stringify(JSON.parse(cur.response.content.text), null, 2); } catch { return cur.response.content.text; } })()) : "";

  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept=".har,.json"><p className="text-sm font-medium">{name || "Drop a .har file (DevTools → Network → Export HAR)"}</p><p className="text-xs text-muted">HAR files often contain cookies and tokens. Here they never leave your browser.</p></FileDrop>
      {err && <Status kind="error">{err}</Status>}
      {har && (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span><b>{entries.length}</b> requests</span>
            <span className="text-muted">{formatBytes(totalSize)} transferred</span>
            <span className="text-muted">{((tEnd - t0) / 1000).toFixed(2)} s total</span>
            <span className="text-bad">{entries.filter((e) => e.response.status >= 400 || e.response.status === 0).length} failed</span>
            <TextInput value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter URLs" className="ml-auto w-52" />
            <Segmented size="sm" value={type} onChange={setType} options={[["all", "All"], ["fetch", "XHR/Fetch"], ["document", "Doc"], ["script", "JS"], ["stylesheet", "CSS"], ["image", "Img"], ["font", "Font"]]} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <Pane title="Requests" bodyClassName="max-h-[600px] overflow-auto">
              <table className="w-full text-[12px]">
                <thead className="sticky top-0 bg-surface-2 text-left text-muted"><tr><th className="px-2 py-1.5">Status</th><th className="px-2">Method</th><th className="px-2">URL</th><th className="px-2 text-right">Size</th><th className="px-2 text-right">Time</th><th className="w-40 px-2">Waterfall</th></tr></thead>
                <tbody>
                  {shown.map(({ e, i }) => {
                    const start = new Date(e.startedDateTime).getTime() - t0;
                    const u = new URL(e.request.url);
                    return (
                      <tr key={i} onClick={() => setSel(i)} className={clsx("cursor-pointer border-t border-border hover:bg-surface-2", sel === i && "bg-accent-soft")}>
                        <td className={clsx("px-2 py-1 font-mono font-semibold", e.response.status >= 400 || e.response.status === 0 ? "text-bad" : e.response.status >= 300 ? "text-warn" : "text-ok")}>{e.response.status || "ERR"}</td>
                        <td className="px-2 font-mono">{e.request.method}</td>
                        <td className="max-w-[320px] truncate px-2" title={e.request.url}><span className="text-faint">{u.host}</span>{u.pathname}</td>
                        <td className="px-2 text-right tabular-nums text-muted">{formatBytes(Math.max(0, e.response._transferSize ?? e.response.bodySize ?? 0))}</td>
                        <td className="px-2 text-right tabular-nums">{Math.round(e.time)} ms</td>
                        <td className="px-2"><div className="relative h-2 rounded bg-surface-3"><div className="absolute h-2 rounded bg-accent" style={{ left: `${(start / (tEnd - t0)) * 100}%`, width: `${Math.max(0.5, (e.time / (tEnd - t0)) * 100)}%` }} /></div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Pane>
            {cur ? (
              <Pane title={<Segmented size="sm" value={tab} onChange={setTab} options={[["headers", "Headers"], ["request", "Request"], ["response", "Response"], ["timing", "Timing"]]} />} bodyClassName="max-h-[600px] overflow-auto">
                {tab === "headers" && (
                  <div className="space-y-3 p-3 text-[12px]">
                    <p className="font-mono break-all">{cur.request.method} {cur.request.url}</p>
                    {[["Request headers", cur.request.headers], ["Response headers", cur.response.headers]].map(([t, hs]) => (
                      <div key={t as string}><div className="mb-1 font-semibold">{t as string}</div><table className="w-full"><tbody>{(hs as any[]).map((h, k) => <tr key={k} className="border-b border-border"><td className="w-44 py-1 pr-2 font-mono text-accent">{h.name}</td><td className="py-1 font-mono break-all">{h.value}</td></tr>)}</tbody></table></div>
                    ))}
                  </div>
                )}
                {tab === "request" && <pre className="p-3 font-mono text-[12px] whitespace-pre-wrap">{cur.request.postData?.text ?? (cur.request.queryString?.length ? cur.request.queryString.map((q: any) => `${q.name}=${q.value}`).join("\n") : "(no body)")}</pre>}
                {tab === "response" && (body ? <><div className="flex justify-end p-1"><CopyButton text={body} /></div><CodeEditor value={body} readOnly lang={/json/.test(cur.response.content.mimeType) ? "json" : /html/.test(cur.response.content.mimeType) ? "html" : "text"} minHeight="0" /></> : <p className="p-4 text-sm text-muted">Response body wasn&apos;t saved in this HAR.</p>)}
                {tab === "timing" && (
                  <table className="w-full text-[12.5px]"><tbody>{Object.entries(cur.timings ?? {}).filter(([, v]) => typeof v === "number" && (v as number) >= 0).map(([k, v]) => <tr key={k} className="border-b border-border"><td className="px-3 py-1.5 capitalize">{k}</td><td className="px-3 text-right tabular-nums">{Math.round(v as number)} ms</td><td className="w-1/2 px-3"><div className="h-2 rounded bg-accent" style={{ width: `${Math.min(100, ((v as number) / Math.max(1, cur.time)) * 100)}%` }} /></td></tr>)}</tbody></table>
                )}
              </Pane>
            ) : <div className="grid place-items-center rounded-xl border border-dashed border-border p-10 text-sm text-muted">Select a request.</div>}
          </div>
        </>
      )}
    </div>
  );
}
