"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, Pane, Status, TextArea, TextInput, Toggle } from "@/components/ui/kit";

const SAMPLE = "https://user:p%40ss@api.example.com:8443/v1/orders/42?status=paid&tag=a&tag=b&q=hello%20world&utm_source=newsletter#items";

function Parse() {
  const [url, setUrl] = usePref("url:parse", SAMPLE);
  const r = useMemo(() => {
    try {
      const u = new URL(url.trim());
      return { u };
    } catch {
      try {
        return { u: new URL(url.trim(), "https://example.com"), relative: true };
      } catch {
        return { error: "Not a valid URL." };
      }
    }
  }, [url]);
  const u = r.u;
  const parts: [string, string][] = u
    ? [
        ["Protocol", u.protocol.replace(":", "")], ["Username", decodeURIComponent(u.username)], ["Password", decodeURIComponent(u.password)], ["Hostname", u.hostname], ["Port", u.port || `(default ${u.protocol === "https:" ? 443 : u.protocol === "http:" ? 80 : "-"})`],
        ["Origin", u.origin], ["Path", decodeURIComponent(u.pathname)], ["Query string", u.search], ["Fragment", decodeURIComponent(u.hash.slice(1))],
        ["TLD", u.hostname.split(".").pop() ?? ""], ["Path segments", u.pathname.split("/").filter(Boolean).map(decodeURIComponent).join("  ›  ")],
      ]
    : [];
  return (
    <div className="space-y-4">
      <Pane title="URL"><TextArea value={url} onChange={(e) => setUrl(e.target.value)} rows={3} className="break-all" /></Pane>
      {r.error && <Status kind="error">{r.error}</Status>}
      {r.relative && <Status kind="info">Relative URL, resolved against https://example.com for display.</Status>}
      {u && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Pane title="Parts">
            <table className="w-full text-[13px]">
              <tbody>
                {parts.filter(([, v]) => v).map(([k, v]) => (
                  <tr key={k} className="group border-b border-border last:border-0">
                    <td className="w-36 px-3.5 py-2 text-muted">{k}</td>
                    <td className="px-3.5 py-2 font-mono text-[12.5px] break-all">{v}</td>
                    <td className="w-10"><CopyButton text={v} label="" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Pane>
          <Pane title={`Query parameters (${[...u.searchParams].length})`}>
            <table className="w-full text-[13px]">
              <tbody>
                {[...u.searchParams].map(([k, v], i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className="w-1/3 px-3.5 py-2 font-mono text-[12.5px] text-accent">{k}</td>
                    <td className="px-3.5 py-2 font-mono text-[12.5px] break-all">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {[...u.searchParams.keys()].some((k) => /^utm_|^fbclid$|^gclid$/.test(k)) && (
              <div className="border-t border-border p-3">
                <p className="mb-1 text-[12px] text-muted">Without tracking parameters:</p>
                {(() => {
                  const c = new URL(u.href);
                  [...c.searchParams.keys()].filter((k) => /^utm_|^fbclid$|^gclid$|^mc_/.test(k)).forEach((k) => c.searchParams.delete(k));
                  return <div className="flex items-center gap-2"><code className="flex-1 font-mono text-[12px] break-all">{c.href}</code><CopyButton text={c.href} label="" /></div>;
                })()}
              </div>
            )}
          </Pane>
        </div>
      )}
    </div>
  );
}

function Build() {
  const [base, setBase] = useState("https://api.example.com/v1/search");
  const [rows, setRows] = useState<{ k: string; v: string; on: boolean }[]>([{ k: "q", v: "hello world", on: true }, { k: "page", v: "2", on: true }, { k: "sort", v: "-created_at", on: true }, { k: "filter[status]", v: "paid", on: false }]);
  const [plus, setPlus] = useState(false);
  const [paste, setPaste] = useState("");
  const qs = rows.filter((r) => r.on && r.k).map((r) => `${encodeURIComponent(r.k)}=${encodeURIComponent(r.v)}`.replace(/%20/g, plus ? "+" : "%20")).join("&");
  const full = base + (qs ? (base.includes("?") ? "&" : "?") + qs : "");
  const set = (i: number, patch: Partial<(typeof rows)[0]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-4">
      <TextInput value={base} onChange={(e) => setBase(e.target.value)} placeholder="Base URL" className="!h-10 w-full font-mono" />
      <Pane title="Parameters" actions={<Toggle checked={plus} onChange={setPlus} label="Spaces as +" />}>
        <div className="space-y-1.5 p-3">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="checkbox" checked={r.on} onChange={(e) => set(i, { on: e.target.checked })} className="accent-[var(--accent)]" />
              <TextInput value={r.k} onChange={(e) => set(i, { k: e.target.value })} placeholder="key" className="w-48 font-mono" />
              <TextInput value={r.v} onChange={(e) => set(i, { v: e.target.value })} placeholder="value" className="flex-1 font-mono" />
              <Button size="sm" variant="ghost" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          ))}
          <Button size="sm" onClick={() => setRows([...rows, { k: "", v: "", on: true }])}><Plus className="h-3.5 w-3.5" /> Add parameter</Button>
        </div>
      </Pane>
      <Pane title="Result" actions={<CopyButton text={full} />}>
        <p className="p-3.5 font-mono text-[13px] break-all">{full}</p>
        <p className="border-t border-border px-3.5 py-2 font-mono text-[12px] break-all text-muted">{qs}</p>
      </Pane>
      <div className="flex gap-2">
        <TextInput value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste a URL or query string to edit it" className="flex-1 font-mono" />
        <Button onClick={() => {
          try {
            const s = paste.trim();
            const u = new URL(s.startsWith("?") || !/^\w+:/.test(s) ? `https://x.invalid/${s.startsWith("?") ? "" : "?"}${s}` : s);
            if (!u.hostname.endsWith("x.invalid")) setBase(u.origin + u.pathname);
            setRows([...u.searchParams].map(([k, v]) => ({ k, v, on: true })));
          } catch {}
        }}>Import</Button>
      </div>
    </div>
  );
}

export default function UrlParse({ preset }: ToolProps) {
  return preset?.mode === "build" ? <Build /> : <Parse />;
}
