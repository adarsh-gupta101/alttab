"use client";

import { useDeferredValue, useMemo } from "react";
import { UAParser } from "ua-parser-js";
import { usePref } from "@/lib/storage";
import { CLF, findTimestamp } from "@/lib/logs";
import { BarList, LineChart, Stat, countBy } from "@/components/ui/Charts";
import { FileDrop, Pane, Status, TextArea, formatBytes } from "@/components/ui/kit";

function sample() {
  const ips = ["203.0.113.7", "198.51.100.23", "192.0.2.14", "203.0.113.88", "66.249.66.1", "40.77.167.12"];
  const paths = ["/", "/pricing", "/api/orders", "/api/orders/1842", "/static/app.js", "/static/app.css", "/login", "/wp-login.php", "/favicon.ico", "/api/search?q=shoes"];
  const uas = ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "curl/8.5.0", "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15"];
  const out: string[] = [];
  let seed = 7;
  const r = (n: number) => ((seed = (seed * 16807) % 2147483647) % n);
  const base = Date.UTC(2026, 10, 30, 9, 0, 0);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let i = 0; i < 240; i++) {
    const d = new Date(base + i * 15000 + r(9000));
    const p = paths[r(paths.length)];
    const st = p === "/wp-login.php" ? 404 : r(40) === 0 ? 500 : r(15) === 0 ? 304 : p.startsWith("/api/orders") && r(8) === 0 ? 401 : 200;
    const ts = `${String(d.getUTCDate()).padStart(2, "0")}/${mon[d.getUTCMonth()]}/${d.getUTCFullYear()}:${d.toISOString().slice(11, 19)} +0000`;
    out.push(`${ips[r(ips.length)]} - - [${ts}] "${p.startsWith("/api/orders") && r(4) === 0 ? "POST" : "GET"} ${p} HTTP/1.1" ${st} ${st === 304 ? 0 : 200 + r(48000)} "-" "${uas[r(uas.length)]}" ${(0.002 + r(900) / 1000).toFixed(3)}`);
  }
  return out.join("\n");
}

export default function AccessLog() {
  const [text, setText] = usePref("accesslog:text", "");
  const src = text || sample();
  const d = useDeferredValue(src);
  const reqs = useMemo(() => d.split(/\r?\n/).map((l) => {
    const m = CLF.exec(l);
    if (!m) return null;
    return { ip: m[1], time: findTimestamp(`[${m[4]}]`)?.ms ?? 0, method: m[5], path: m[6], status: +m[8], bytes: m[9] === "-" ? 0 : +m[9], ref: m[10] ?? "", ua: m[11] ?? "", rt: m[12] ? parseFloat(m[12]) : NaN };
  }).filter((x): x is NonNullable<typeof x> => !!x), [d]);
  const st = useMemo(() => {
    if (!reqs.length) return null;
    const bytes = reqs.reduce((a, r) => a + r.bytes, 0);
    const errors = reqs.filter((r) => r.status >= 500).length;
    const client = reqs.filter((r) => r.status >= 400 && r.status < 500).length;
    const times = reqs.map((r) => r.time).filter(Boolean);
    const t0 = Math.min(...times), t1 = Math.max(...times);
    const bucket = Math.max(60000, Math.ceil((t1 - t0) / 60 / 60000) * 60000);
    const per = new Map<number, number>(), perErr = new Map<number, number>();
    for (const r of reqs) { const b = Math.floor((r.time - t0) / bucket); per.set(b, (per.get(b) ?? 0) + 1); if (r.status >= 400) perErr.set(b, (perErr.get(b) ?? 0) + 1); }
    const nb = Math.floor((t1 - t0) / bucket) + 1;
    const rts = reqs.map((r) => r.rt).filter((x) => !Number.isNaN(x)).sort((a, b) => a - b);
    const bots = reqs.filter((r) => /bot|crawl|spider|slurp|curl|wget|python|httpclient/i.test(r.ua)).length;
    const browsers = countBy(reqs, (r) => { const u = new UAParser(r.ua).getResult(); return u.browser.name ? `${u.browser.name}${u.os.name ? ` · ${u.os.name}` : ""}` : r.ua.split(/[/ ]/)[0] || "(none)"; });
    return {
      bytes, errors, client, bucket, t0, bots, browsers,
      ips: new Set(reqs.map((r) => r.ip)).size,
      series: [{ name: "Requests", color: "#6366f1", points: Array.from({ length: nb }, (_, i) => [t0 + i * bucket, per.get(i) ?? 0] as [number, number]) }, { name: "4xx/5xx", color: "#ef4444", points: Array.from({ length: nb }, (_, i) => [t0 + i * bucket, perErr.get(i) ?? 0] as [number, number]) }],
      p50: rts[Math.floor(rts.length * 0.5)], p95: rts[Math.floor(rts.length * 0.95)],
      slow: Object.entries(reqs.reduce<Record<string, number[]>>((a, r) => { if (!Number.isNaN(r.rt)) (a[r.path.split("?")[0]] ??= []).push(r.rt); return a; }, {})).map(([p, v]) => [p, v.reduce((a, b) => a + b, 0) / v.length] as [string, number]).sort((a, b) => b[1] - a[1]),
    };
  }, [reqs]);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-[1fr_300px]">
        <Pane title={text ? "Access log (Combined / Common log format)" : "Access log: showing generated sample, paste yours"}><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder={src.split("\n").slice(0, 4).join("\n")} /></Pane>
        <FileDrop onFiles={async (f) => setText(await f[0].text())}><p className="text-sm">Drop access.log (nginx / Apache)</p></FileDrop>
      </div>
      {!st ? <Status kind="error">No lines in Common/Combined log format found.</Status> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-8">
            <Stat label="Requests" value={reqs.length.toLocaleString()} />
            <Stat label="Unique IPs" value={st.ips.toLocaleString()} />
            <Stat label="Bandwidth" value={formatBytes(st.bytes)} />
            <Stat label="5xx errors" value={st.errors} sub={`${((st.errors / reqs.length) * 100).toFixed(2)}%`} />
            <Stat label="4xx errors" value={st.client} sub={`${((st.client / reqs.length) * 100).toFixed(2)}%`} />
            <Stat label="Bots / scripts" value={`${((st.bots / reqs.length) * 100).toFixed(0)}%`} />
            <Stat label="p50 response" value={st.p50 !== undefined ? `${(st.p50 * 1000).toFixed(0)} ms` : "n/a"} />
            <Stat label="p95 response" value={st.p95 !== undefined ? `${(st.p95 * 1000).toFixed(0)} ms` : "n/a"} />
          </div>
          <Pane title={`Traffic per ${st.bucket / 60000} min`}><div className="p-3"><LineChart series={st.series} xFormat={(x) => new Date(x).toISOString().slice(11, 16)} /></div></Pane>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Pane title="Top paths"><BarList items={countBy(reqs, (r) => r.path.split("?")[0])} /></Pane>
            <Pane title="Status codes"><BarList items={countBy(reqs, (r) => String(r.status))} /></Pane>
            <Pane title="Top IPs"><BarList items={countBy(reqs, (r) => r.ip)} /></Pane>
            <Pane title="404s (broken links / scanners)"><BarList items={countBy(reqs.filter((r) => r.status === 404), (r) => r.path)} color="#f59e0b" /></Pane>
            <Pane title="5xx by path"><BarList items={countBy(reqs.filter((r) => r.status >= 500), (r) => `${r.method} ${r.path.split("?")[0]}`)} color="#ef4444" /></Pane>
            <Pane title="Slowest paths (avg)"><BarList items={st.slow} format={(n) => `${(n * 1000).toFixed(0)} ms`} /></Pane>
            <Pane title="Clients"><BarList items={st.browsers} /></Pane>
            <Pane title="Methods"><BarList items={countBy(reqs, (r) => r.method)} /></Pane>
            <Pane title="Referrers"><BarList items={countBy(reqs, (r) => (r.ref && r.ref !== "-" ? r.ref : undefined))} /></Pane>
          </div>
        </>
      )}
    </div>
  );
}
