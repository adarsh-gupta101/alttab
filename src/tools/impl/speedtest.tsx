"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import { Gauge, Loader2 } from "lucide-react";
import { edge } from "@/lib/edge";
import { Button, Status } from "@/components/ui/kit";
import { LineChart, Stat } from "@/components/ui/Charts";

type Phase = "idle" | "latency" | "download" | "upload" | "done";
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const mbps = (bytes: number, ms: number) => (bytes * 8) / (ms / 1000) / 1e6;

export default function SpeedTest() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [ping, setPing] = useState<number[]>([]);
  const [down, setDown] = useState<[number, number][]>([]);
  const [up, setUp] = useState<[number, number][]>([]);
  const [live, setLive] = useState(0);
  const [colo, setColo] = useState("");
  const [err, setErr] = useState("");
  const stop = useRef(false);

  const run = async () => {
    stop.current = false;
    setErr(""); setPing([]); setDown([]); setUp([]); setLive(0);
    try {
      // latency: tiny requests, measure round trip
      setPhase("latency");
      const meta = await edge<{ colo?: string }>("ip");
      setColo(meta.colo ?? "");
      const pings: number[] = [];
      for (let i = 0; i < 12 && !stop.current; i++) {
        const t = performance.now();
        await fetch(`/api/speed?bytes=0&r=${Math.random()}`, { cache: "no-store" });
        pings.push(performance.now() - t);
        setPing([...pings]);
      }
      // download: increasing sizes until a request takes >1.5 s or 12 s total
      setPhase("download");
      const dl: [number, number][] = [];
      const t0 = performance.now();
      for (let size = 256 * 1024; performance.now() - t0 < 12000 && !stop.current; size = Math.min(size * 2, 50 * 1024 * 1024)) {
        const t = performance.now();
        const r = await fetch(`/api/speed?bytes=${size}&r=${Math.random()}`, { cache: "no-store" });
        const reader = r.body!.getReader();
        let got = 0;
        for (;;) { const { done, value } = await reader.read(); if (done) break; got += value.byteLength; const s = mbps(got, performance.now() - t); setLive(s); }
        const ms = performance.now() - t;
        dl.push([(performance.now() - t0) / 1000, mbps(got, ms)]);
        setDown([...dl]);
        if (ms > 2500 && size >= 50 * 1024 * 1024) break;
      }
      // upload
      setPhase("upload");
      const ul: [number, number][] = [];
      const t1 = performance.now();
      for (let size = 256 * 1024; performance.now() - t1 < 10000 && !stop.current; size = Math.min(size * 2, 25 * 1024 * 1024)) {
        const body = new Uint8Array(size);
        for (let i = 0; i < size; i += 65536) crypto.getRandomValues(body.subarray(i, Math.min(size, i + 65536)));
        const t = performance.now();
        await fetch(`/api/speed?r=${Math.random()}`, { method: "POST", body, cache: "no-store" });
        const ms = performance.now() - t;
        ul.push([(performance.now() - t1) / 1000, mbps(size, ms)]);
        setUp([...ul]);
        setLive(mbps(size, ms));
      }
      setPhase("done");
    } catch (e) {
      setErr((e as Error).message);
      setPhase("idle");
    }
  };
  // ignore the first (warm-up) samples and take the 90th percentile of the rest
  const best = (a: [number, number][]) => { const v = a.slice(1).map((x) => x[1]).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length * 0.9)] ?? v[v.length - 1] : a[0]?.[1] ?? 0; };
  const p = median(ping);
  const jitter = ping.length > 1 ? ping.slice(1).reduce((a, x, i) => a + Math.abs(x - ping[i]), 0) / (ping.length - 1) : 0;
  const busy = phase !== "idle" && phase !== "done";
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-8 shadow-card">
        <div className="text-center">
          <div className="text-[12px] tracking-wider text-faint uppercase">{busy ? `Measuring ${phase}…` : phase === "done" ? "Done" : "Ready"}</div>
          <div className="mt-1 font-mono text-6xl font-bold text-accent tabular-nums">{busy && phase !== "latency" ? live.toFixed(1) : phase === "done" ? best(down).toFixed(1) : "–"}</div>
          <div className="text-sm text-muted">Mbps{busy && phase !== "latency" ? ` (${phase})` : phase === "done" ? " download" : ""}</div>
        </div>
        {busy ? <Button onClick={() => (stop.current = true)}><Loader2 className="h-4 w-4 animate-spin" /> Stop</Button> : <Button variant="primary" onClick={run}><Gauge className="h-4 w-4" /> {phase === "done" ? "Run again" : "Start test"}</Button>}
      </div>
      {err && <Status kind="error">{err}</Status>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Download" value={down.length ? `${best(down).toFixed(1)} Mbps` : "–"} />
        <Stat label="Upload" value={up.length ? `${best(up).toFixed(1)} Mbps` : "–"} />
        <Stat label="Latency (median)" value={ping.length ? `${p.toFixed(0)} ms` : "–"} />
        <Stat label="Jitter" value={ping.length > 1 ? `${jitter.toFixed(1)} ms` : "–"} />
        <Stat label="Server" value={colo ? `Cloudflare ${colo}` : "–"} />
      </div>
      {(down.length > 0 || up.length > 0) && (
        <div className={clsx("rounded-xl border border-border bg-surface p-3")}>
          <LineChart series={[{ name: "Download Mbps", color: "#6366f1", points: down }, { name: "Upload Mbps", color: "#10b981", points: up }]} xFormat={(x) => `${x.toFixed(0)}s`} yFormat={(y) => y.toFixed(0)} />
        </div>
      )}
      <p className="text-xs text-faint">Measures throughput between your browser and the nearest Cloudflare data centre using alttab&apos;s edge function. Results depend on Wi-Fi, VPNs and other traffic; run it a few times. Uses up to ~150 MB of data.</p>
    </div>
  );
}
