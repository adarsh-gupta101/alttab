"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Plug, PlugZap, Send, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { Button, CopyButton, Pane, Segmented, Status, TextArea, TextInput, Toggle } from "@/components/ui/kit";

type Msg = { t: number; dir: "in" | "out" | "sys"; data: string; event?: string; size?: number };
type Kind = "ws" | "sse";

export default function LiveConn({ preset }: ToolProps) {
  const kind = (preset?.kind as Kind) ?? "ws";
  const [url, setUrl] = useState(kind === "ws" ? "wss://echo.websocket.org" : "https://sse.dev/test");
  const [protocols, setProtocols] = useState("");
  const [state, setState] = useState<"idle" | "connecting" | "open" | "closed">("idle");
  const [log, setLog] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('{"type":"ping","id":1}');
  const [binary, setBinary] = useState<"text" | "hex">("text");
  const [pretty, setPretty] = useState(true);
  const [filter, setFilter] = useState("");
  const [creds, setCreds] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const es = useRef<EventSource | null>(null);
  const t0 = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);
  const push = (m: Omit<Msg, "t">) => setLog((l) => [...l.slice(-1999), { ...m, t: Date.now() }]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [log.length]);
  useEffect(() => {
    return () => {
      ws.current?.close();
      es.current?.close();
    };
  }, []);

  const connect = () => {
    t0.current = Date.now();
    setState("connecting");
    push({ dir: "sys", data: `Connecting to ${url}…` });
    try {
      if (kind === "ws") {
        const s = new WebSocket(url, protocols.split(",").map((p) => p.trim()).filter(Boolean));
        s.binaryType = "arraybuffer";
        s.onopen = () => { setState("open"); push({ dir: "sys", data: `Connected in ${Date.now() - t0.current} ms${s.protocol ? ` · protocol ${s.protocol}` : ""}${s.extensions ? ` · ${s.extensions}` : ""}` }); };
        s.onmessage = (e) => {
          if (typeof e.data === "string") push({ dir: "in", data: e.data, size: new Blob([e.data]).size });
          else { const b = new Uint8Array(e.data as ArrayBuffer); push({ dir: "in", data: `[binary ${b.length} B] ${[...b.slice(0, 256)].map((x) => x.toString(16).padStart(2, "0")).join(" ")}${b.length > 256 ? " …" : ""}`, size: b.length }); }
        };
        s.onerror = () => push({ dir: "sys", data: "Error (the browser hides details; check the URL, TLS and that the server accepts this origin)" });
        s.onclose = (e) => { setState("closed"); push({ dir: "sys", data: `Closed · code ${e.code}${e.reason ? ` · ${e.reason}` : ""}${e.wasClean ? "" : " · not clean"}` }); };
        ws.current = s;
      } else {
        const s = new EventSource(url, { withCredentials: creds });
        s.onopen = () => { setState("open"); push({ dir: "sys", data: `Stream open in ${Date.now() - t0.current} ms` }); };
        s.onmessage = (e) => push({ dir: "in", data: e.data, event: "message", size: e.data.length });
        s.onerror = () => { push({ dir: "sys", data: s.readyState === EventSource.CLOSED ? "Stream closed by server or failed (check CORS and Content-Type: text/event-stream)" : "Connection lost; browser is retrying…" }); if (s.readyState === EventSource.CLOSED) setState("closed"); };
        // capture named events too
        const orig = s.addEventListener.bind(s);
        ["update", "ping", "heartbeat", "error-event", "data", "notification", "progress", "done"].forEach((n) => orig(n, (e: Event) => push({ dir: "in", data: (e as MessageEvent).data, event: n })));
        es.current = s;
      }
    } catch (e) {
      setState("closed");
      push({ dir: "sys", data: (e as Error).message });
    }
  };
  const disconnect = () => { ws.current?.close(1000, "bye"); es.current?.close(); if (kind === "sse") { setState("closed"); push({ dir: "sys", data: "Closed by you" }); } };
  const send = () => {
    if (!ws.current || ws.current.readyState !== WebSocket.OPEN) return;
    if (binary === "hex") { const b = Uint8Array.from(draft.replace(/[^0-9a-f]/gi, "").match(/../g) ?? [], (h) => parseInt(h, 16)); ws.current.send(b); push({ dir: "out", data: `[binary ${b.length} B] ${draft}`, size: b.length }); }
    else { ws.current.send(draft); push({ dir: "out", data: draft, size: new Blob([draft]).size }); }
  };
  const show = (d: string) => { if (!pretty) return d; try { const j = JSON.parse(d); return typeof j === "object" ? JSON.stringify(j, null, 2) : d; } catch { return d; } };
  const shown = log.filter((m) => !filter || m.data.toLowerCase().includes(filter.toLowerCase()));
  const stats = { in: log.filter((m) => m.dir === "in").length, out: log.filter((m) => m.dir === "out").length };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <TextInput value={url} onChange={(e) => setUrl(e.target.value)} className="!h-11 min-w-72 flex-1 font-mono" placeholder={kind === "ws" ? "wss://…" : "https://…/events"} disabled={state === "open" || state === "connecting"} />
        {kind === "ws" && <TextInput value={protocols} onChange={(e) => setProtocols(e.target.value)} className="!h-11 w-44 font-mono text-[12px]" placeholder="subprotocols" disabled={state === "open"} />}
        {state === "open" || state === "connecting" ? <Button onClick={disconnect}><Plug className="h-4 w-4" /> Disconnect</Button> : <Button variant="primary" onClick={connect}><PlugZap className="h-4 w-4" /> Connect</Button>}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
        <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium", state === "open" ? "bg-ok/15 text-ok" : state === "connecting" ? "bg-warn/15 text-warn" : "bg-surface-3 text-muted")}><span className={clsx("h-1.5 w-1.5 rounded-full", state === "open" ? "animate-pulse bg-ok" : "bg-current")} />{state}</span>
        <span className="text-muted">↓ {stats.in} {kind === "ws" && `· ↑ ${stats.out}`}</span>
        {kind === "sse" && <Toggle checked={creds} onChange={setCreds} label="Send cookies (withCredentials)" />}
        <Toggle checked={pretty} onChange={setPretty} label="Pretty JSON" />
        <TextInput value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter messages…" className="h-8 w-48" />
        <div className="ml-auto flex gap-2"><CopyButton text={() => log.map((m) => `${new Date(m.t).toISOString()} ${m.dir === "in" ? "<<" : m.dir === "out" ? ">>" : "--"} ${m.data}`).join("\n")} label="Copy log" /><Button size="sm" onClick={() => setLog([])}><Trash2 className="h-3.5 w-3.5" /></Button></div>
      </div>
      <div className="h-[440px] overflow-auto rounded-xl border border-border bg-surface p-2 font-mono text-[12px]">
        {!shown.length && <p className="p-4 text-center font-sans text-sm text-faint">Messages appear here.</p>}
        {shown.map((m, i) => (
          <div key={i} className={clsx("mb-1 flex gap-2 rounded-lg px-2 py-1.5", m.dir === "in" ? "bg-accent/5" : m.dir === "out" ? "bg-ok/5" : "text-faint")}>
            <span className="w-20 shrink-0 text-[10.5px] text-faint">{new Date(m.t).toISOString().slice(11, 23)}</span>
            <span className={clsx("w-4 shrink-0 font-bold", m.dir === "in" ? "text-accent" : m.dir === "out" ? "text-ok" : "")}>{m.dir === "in" ? "↓" : m.dir === "out" ? "↑" : "•"}</span>
            {m.event && m.event !== "message" && <span className="shrink-0 rounded bg-surface-3 px-1 text-[10.5px]">{m.event}</span>}
            <pre className="min-w-0 flex-1 break-all whitespace-pre-wrap">{m.dir === "sys" ? m.data : show(m.data)}</pre>
            {m.size !== undefined && <span className="shrink-0 text-[10.5px] text-faint">{m.size} B</span>}
          </div>
        ))}
        <div ref={bottom} />
      </div>
      {kind === "ws" ? (
        <Pane title="Send" actions={<Segmented value={binary} onChange={setBinary} size="sm" options={[["text", "Text"], ["hex", "Binary (hex)"]]} />}>
          <div className="flex gap-2 p-2">
            <TextArea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} className="flex-1" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
            <Button variant="primary" onClick={send} disabled={state !== "open"}><Send className="h-4 w-4" /> Send</Button>
          </div>
          <p className="px-3 pb-2 text-[11px] text-faint">Ctrl/⌘+Enter to send. Browsers can&apos;t set custom headers on WebSockets; pass tokens in the URL or the first message.</p>
        </Pane>
      ) : <Status kind="info">EventSource is receive-only and can&apos;t send custom headers. The server must allow this origin via CORS. Named events listened for: message, update, ping, heartbeat, data, notification, progress, done.</Status>}
    </div>
  );
}
