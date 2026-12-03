"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { ArrowRight, Loader2, Search } from "lucide-react";
import type { ToolProps } from "..";
import { edge } from "@/lib/edge";
import { Button, CopyButton, Pane, Status, TextInput } from "@/components/ui/kit";
import { Stat } from "@/components/ui/Charts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Kind = "ip" | "ssl" | "headers" | "whois" | "redirects";

const PLACEHOLDER: Record<Kind, string> = { ip: "", ssl: "example.com", headers: "https://example.com", whois: "example.com, 1.1.1.1 or AS13335", redirects: "http://bit.ly/… or http://example.com" };
const DEFAULT: Record<Kind, string> = { ip: "", ssl: "github.com", headers: "https://github.com", whois: "cloudflare.com", redirects: "http://github.com" };

export default function Net({ preset }: ToolProps) {
  const kind = (preset?.kind as Kind) ?? "ip";
  const [q, setQ] = useState(DEFAULT[kind]);
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (value: string) => {
    setBusy(true); setErr(""); setData(null);
    try {
      const path = kind === "ip" ? "ip" : kind === "ssl" ? `ssl?host=${encodeURIComponent(value)}` : kind === "headers" ? `headers?url=${encodeURIComponent(value)}` : kind === "whois" ? `whois?q=${encodeURIComponent(value)}` : `redirects?url=${encodeURIComponent(value)}`;
      setData(await edge(path));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }, [kind]);
  useEffect(() => { if (kind === "ip") run(""); }, [kind, run]);
  return (
    <div className="space-y-4">
      {kind !== "ip" && (
        <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) run(q.trim()); }} className="flex gap-2">
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={PLACEHOLDER[kind]} className="!h-11 flex-1 font-mono" autoFocus />
          <Button variant="primary" type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} {kind === "redirects" ? "Trace" : "Check"}</Button>
        </form>
      )}
      {busy && kind === "ip" && <Status kind="info">Looking up your connection…</Status>}
      {err && <Status kind="error">{err}</Status>}
      {data && kind === "ip" && <IpView d={data} />}
      {data && kind === "ssl" && <SslView d={data} />}
      {data && kind === "headers" && <HeadersView d={data} />}
      {data && kind === "whois" && <WhoisView d={data} />}
      {data && kind === "redirects" && <RedirectsView d={data} />}
      <p className="text-xs text-faint">{kind === "ip" ? "Read from the request as it reaches Cloudflare's edge; nothing is logged." : "Fetched by an alttab edge function because browsers can't make this request directly (CORS). Only public hosts are allowed and nothing is stored."}</p>
    </div>
  );
}

function IpView({ d }: { d: any }) {
  const flag = typeof d.country === "string" && d.country.length === 2 ? String.fromCodePoint(...[...d.country.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : "";
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-surface p-6 text-center shadow-card">
        <div className="text-[12px] text-faint">Your public IP{d.ipv6 ? "v6" : "v4"} address</div>
        <div className="mt-1 flex items-center justify-center gap-3 font-mono text-3xl font-bold break-all text-accent sm:text-4xl">{d.ip}<CopyButton text={d.ip} label="" /></div>
        <div className="mt-2 text-sm text-muted">{flag} {[d.city, d.region, d.country].filter(Boolean).join(", ")}</div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="ISP / network" value={<span className="text-base">{d.asOrganization ?? "n/a"}</span>} sub={d.asn ? `AS${d.asn}` : undefined} />
        <Stat label="Time zone" value={<span className="text-base">{d.timezone ?? "n/a"}</span>} />
        <Stat label="Coordinates (approx.)" value={<span className="text-base">{d.latitude ? `${d.latitude}, ${d.longitude}` : "n/a"}</span>} />
        <Stat label="Cloudflare edge" value={d.colo ?? "n/a"} sub={d.clientTcpRtt ? `TCP RTT ${d.clientTcpRtt} ms` : undefined} />
        <Stat label="HTTP" value={d.httpProtocol ?? "n/a"} />
        <Stat label="TLS" value={d.tlsVersion ?? "n/a"} sub={d.tlsCipher} />
        <Stat label="Postal code" value={d.postalCode ?? "n/a"} />
        <Stat label="Continent" value={d.continent ?? "n/a"} />
      </div>
      <Pane title="Request details"><table className="w-full text-[12.5px]"><tbody>{[["User-Agent", d.userAgent], ["Accept-Language", d.acceptLanguage]].map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-40 px-3.5 py-2 text-muted">{k}</td><td className="px-3 py-2 font-mono break-all">{v}</td></tr>)}</tbody></table></Pane>
    </div>
  );
}

function daysLeft(iso: string) { return Math.floor((Date.parse(iso + (iso.endsWith("Z") ? "" : "Z")) - Date.now()) / 86400000); }

function SslView({ d }: { d: any }) {
  const current = d.certs?.find((c: any) => c.names?.some((n: string) => n === d.host || (n.startsWith("*.") && d.host.endsWith(n.slice(1)) && d.host.split(".").length === n.split(".").length))) ?? d.certs?.[0];
  const left = current ? daysLeft(current.notAfter) : null;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <div className={clsx("rounded-xl border p-4 shadow-card", d.live.ok ? "border-ok/40 bg-ok/5" : "border-bad/40 bg-bad/5")}>
          <div className="text-[12px] text-faint">Live HTTPS handshake</div>
          <div className={clsx("mt-1 text-xl font-semibold", d.live.ok ? "text-ok" : "text-bad")}>{d.live.ok ? "✓ Valid & trusted" : "✗ Failed"}</div>
          <div className="text-[12px] text-muted">{d.live.ok ? `HTTP ${d.live.status} in ${d.live.ms} ms` : d.live.error}</div>
        </div>
        <div className={clsx("rounded-xl border p-4 shadow-card", left === null ? "border-border" : left < 14 ? "border-bad/40 bg-bad/5" : left < 30 ? "border-warn/40 bg-warn/5" : "border-border")}>
          <div className="text-[12px] text-faint">Expires</div>
          <div className="mt-1 text-xl font-semibold">{left === null ? "Unknown" : left < 0 ? "Expired" : `in ${left} days`}</div>
          <div className="text-[12px] text-muted">{current ? new Date(current.notAfter + "Z").toUTCString() : "No CT log entry found"}</div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
          <div className="text-[12px] text-faint">HSTS</div>
          <div className={clsx("mt-1 text-xl font-semibold", d.live.hsts ? "text-ok" : "text-warn")}>{d.live.hsts ? "Enabled" : "Not set"}</div>
          <div className="truncate font-mono text-[11px] text-muted">{d.live.hsts ?? "Add Strict-Transport-Security"}</div>
        </div>
      </div>
      {current && (
        <Pane title="Most recent certificate (from Certificate Transparency logs)">
          <table className="w-full text-[13px]"><tbody>
            {[["Common name", current.cn], ["Issuer", current.issuer], ["Valid from", current.notBefore], ["Valid until", current.notAfter], ["Serial", current.serial], ["Names (SAN)", current.names.join(", ")], ["crt.sh", `https://crt.sh/?id=${current.id}`]].map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-36 px-3.5 py-2 align-top text-muted">{k}</td><td className="px-3 py-2 font-mono text-[12px] break-all">{v}</td></tr>)}
          </tbody></table>
        </Pane>
      )}
      {d.ctError && <Status kind="info">{d.ctError}</Status>}
      {d.certs?.length > 1 && (
        <Pane title={`Unexpired certificates logged for ${d.host} (${d.certs.length})`}>
          <table className="w-full text-[12px]"><thead className="bg-surface-2 text-left text-muted"><tr><th className="px-3 py-1.5">Issuer</th><th className="px-3">Not before</th><th className="px-3">Not after</th><th className="px-3">Names</th></tr></thead><tbody>
            {d.certs.map((c: any) => <tr key={c.id} className="border-t border-border"><td className="px-3 py-1.5">{/O=([^,]+)/.exec(c.issuer)?.[1] ?? c.issuer}</td><td className="px-3 font-mono">{c.notBefore.slice(0, 10)}</td><td className="px-3 font-mono">{c.notAfter.slice(0, 10)}</td><td className="max-w-xs truncate px-3 font-mono" title={c.names.join("\n")}>{c.names.join(", ")}</td></tr>)}
          </tbody></table>
        </Pane>
      )}
    </div>
  );
}

const SEC: [string, string, (v: string) => "ok" | "warn" | "bad"][] = [
  ["strict-transport-security", "Forces HTTPS for future visits.", (v) => (/max-age=(\d+)/.exec(v)?.[1] && +/max-age=(\d+)/.exec(v)![1] >= 15552000 ? "ok" : "warn")],
  ["content-security-policy", "Restricts where scripts, styles and frames load from; the main XSS defence.", (v) => (/unsafe-inline|unsafe-eval|\*/.test(v) && !/nonce-|strict-dynamic/.test(v) ? "warn" : "ok")],
  ["x-content-type-options", "Stops MIME sniffing.", (v) => (v.toLowerCase() === "nosniff" ? "ok" : "warn")],
  ["x-frame-options", "Prevents click-jacking (or use CSP frame-ancestors).", () => "ok"],
  ["referrer-policy", "Controls how much of the URL is leaked to other sites.", (v) => (/unsafe-url|no-referrer-when-downgrade/.test(v) ? "warn" : "ok")],
  ["permissions-policy", "Disables powerful browser features you don't use.", () => "ok"],
  ["cross-origin-opener-policy", "Isolates your window from cross-origin popups.", () => "ok"],
  ["cross-origin-resource-policy", "Limits who can embed your resources.", () => "ok"],
];

function HeadersView({ d }: { d: any }) {
  const h = new Map<string, string>(d.headers);
  const csp = h.get("content-security-policy") ?? "";
  const results = SEC.map(([name, why, check]) => {
    let v = h.get(name);
    if (!v && name === "x-frame-options" && /frame-ancestors/.test(csp)) v = "(covered by CSP frame-ancestors)";
    return { name, why, v, level: v ? check(v) : "bad" as const };
  });
  const score = results.reduce((a, r) => a + (r.level === "ok" ? 2 : r.level === "warn" ? 1 : 0), 0);
  const grade = score >= 15 ? "A+" : score >= 13 ? "A" : score >= 10 ? "B" : score >= 7 ? "C" : score >= 4 ? "D" : "F";
  const leaks = ["server", "x-powered-by", "x-aspnet-version", "x-aspnetmvc-version", "x-generator"].filter((k) => h.has(k));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <div className="flex items-center gap-4 rounded-xl border border-border bg-surface p-4 shadow-card md:col-span-2"><div className={clsx("flex h-16 w-16 items-center justify-center rounded-2xl text-3xl font-black text-white", grade.startsWith("A") ? "bg-ok" : grade === "B" || grade === "C" ? "bg-warn" : "bg-bad")}>{grade}</div><div><div className="font-semibold">Security headers grade</div><div className="font-mono text-[12px] text-muted break-all">{d.url}</div></div></div>
        <Stat label="Status" value={`${d.status} ${d.statusText ?? ""}`} />
        <Stat label="Response time" value={`${d.ms} ms`} />
      </div>
      <Pane title="Security headers">
        <ul className="divide-y divide-border">{results.map((r) => <li key={r.name} className="flex gap-3 px-3.5 py-2.5 text-[13px]"><span className={clsx("mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full", r.level === "ok" ? "bg-ok" : r.level === "warn" ? "bg-warn" : "bg-bad")} /><div className="min-w-0 flex-1"><div className="font-mono font-semibold">{r.name}</div><div className="text-[12px] text-muted">{r.why}</div>{r.v && <div className="mt-0.5 font-mono text-[11.5px] break-all text-faint">{r.v}</div>}</div><span className={clsx("text-[12px] font-medium", r.level === "ok" ? "text-ok" : r.level === "warn" ? "text-warn" : "text-bad")}>{r.level === "ok" ? "Good" : r.level === "warn" ? "Weak" : "Missing"}</span></li>)}</ul>
      </Pane>
      {leaks.length > 0 && <Status kind="info">Information disclosure: {leaks.map((k) => `${k}: ${h.get(k)}`).join(" · ")}. Consider removing version details.</Status>}
      {d.cookies?.length > 0 && <Pane title="Cookies"><ul className="divide-y divide-border font-mono text-[12px]">{d.cookies.map((c: string, i: number) => <li key={i} className="px-3.5 py-2 break-all">{c} <span className="ml-2 font-sans text-[11px]">{!/;\s*secure/i.test(c) && <span className="text-bad">no Secure </span>}{!/;\s*httponly/i.test(c) && <span className="text-warn">no HttpOnly </span>}{!/;\s*samesite/i.test(c) && <span className="text-warn">no SameSite</span>}</span></li>)}</ul></Pane>}
      <Pane title="All response headers" actions={<CopyButton text={d.headers.map(([k, v]: string[]) => `${k}: ${v}`).join("\n")} />}><table className="w-full text-[12.5px]"><tbody>{d.headers.map(([k, v]: string[], i: number) => <tr key={i} className="border-b border-border last:border-0"><td className="w-64 px-3.5 py-1.5 font-mono text-muted">{k}</td><td className="px-3 py-1.5 font-mono break-all">{v}</td></tr>)}</tbody></table></Pane>
    </div>
  );
}

function WhoisView({ d }: { d: any }) {
  const r = d.data;
  const ev = (a: string) => r.events?.find((e: any) => e.eventAction === a)?.eventDate;
  const vcard = (e: any) => { const v = e.vcardArray?.[1] ?? []; const get = (k: string) => v.find((x: any) => x[0] === k)?.[3]; return { name: get("fn"), org: get("org"), email: get("email"), country: v.find((x: any) => x[0] === "adr")?.[1]?.cc ?? (Array.isArray(get("adr")) ? get("adr").slice(-1)[0] : undefined) }; };
  const entities: { roles: string[]; name?: string; org?: string; email?: string; handle?: string }[] = [];
  const walk = (list: any[]) => list?.forEach((e) => { entities.push({ roles: e.roles ?? [], handle: e.handle, ...vcard(e) }); walk(e.entities); });
  walk(r.entities);
  const registrar = entities.find((e) => e.roles.includes("registrar"));
  const created = ev("registration"), expires = ev("expiration"), changed = ev("last changed");
  const rows: [string, string | undefined][] = [
    ["Name", r.ldhName ?? r.name ?? r.handle], ["Handle", r.handle], ["Type", r.objectClassName], ["Status", r.status?.join(", ")],
    ["Registrar", registrar?.name ?? registrar?.org], ["Registered", created], ["Expires", expires], ["Updated", changed],
    ["Name servers", r.nameservers?.map((n: any) => n.ldhName?.toLowerCase()).join(", ")], ["DNSSEC", r.secureDNS ? (r.secureDNS.delegationSigned ? "signed" : "unsigned") : undefined],
    ["IP range", r.startAddress ? `${r.startAddress} – ${r.endAddress}` : undefined], ["CIDR", r.cidr0_cidrs?.map((c: any) => `${c.v4prefix ?? c.v6prefix}/${c.length}`).join(", ")],
    ["Country", r.country], ["ASN range", r.startAutnum ? `${r.startAutnum}–${r.endAutnum}` : undefined],
  ];
  return (
    <div className="space-y-4">
      {(created || expires) && <div className="grid grid-cols-2 gap-3 md:grid-cols-4"><Stat label="Registered" value={created?.slice(0, 10) ?? "n/a"} sub={created ? `${Math.floor((Date.now() - Date.parse(created)) / 31557600000)} years ago` : undefined} /><Stat label="Expires" value={expires?.slice(0, 10) ?? "n/a"} sub={expires ? `in ${Math.floor((Date.parse(expires) - Date.now()) / 86400000)} days` : undefined} /><Stat label="Registrar" value={<span className="text-sm">{registrar?.name ?? registrar?.org ?? "n/a"}</span>} /><Stat label="Updated" value={changed?.slice(0, 10) ?? "n/a"} /></div>}
      <Pane title="Registration data (RDAP)"><table className="w-full text-[13px]"><tbody>{rows.filter(([, v]) => v).map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-36 px-3.5 py-2 align-top text-muted">{k}</td><td className="px-3 py-2 font-mono text-[12.5px] break-all">{v}</td></tr>)}</tbody></table></Pane>
      {entities.length > 0 && <Pane title="Contacts"><ul className="divide-y divide-border text-[12.5px]">{entities.map((e, i) => <li key={i} className="flex flex-wrap gap-x-4 px-3.5 py-2"><span className="w-32 text-muted">{e.roles.join(", ")}</span><span>{e.name ?? e.org ?? e.handle ?? "(redacted)"}</span>{e.email && <span className="font-mono text-faint">{e.email}</span>}</li>)}</ul></Pane>}
      <Pane title="Raw RDAP JSON" actions={<CopyButton text={JSON.stringify(r, null, 2)} />}><pre className="max-h-80 overflow-auto p-3 font-mono text-[11.5px]">{JSON.stringify(r, null, 2)}</pre></Pane>
      <p className="text-[11.5px] text-faint">Source: {d.source}</p>
    </div>
  );
}

function RedirectsView({ d }: { d: any }) {
  const hops = d.hops as any[];
  const total = hops.reduce((a, h) => a + (h.ms ?? 0), 0);
  const final = hops[hops.length - 1];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Redirects" value={Math.max(0, hops.filter((h) => h.status >= 300 && h.status < 400).length)} />
        <Stat label="Final status" value={final?.status || "error"} />
        <Stat label="Total time" value={`${total} ms`} />
        <Stat label="HTTPS at the end" value={final?.url?.startsWith("https:") ? "Yes" : "No"} />
      </div>
      {final && <Pane title="Final destination" actions={<CopyButton text={final.url} />}><p className="p-3.5 font-mono text-[13px] break-all">{final.url}</p></Pane>}
      <div className="space-y-2">
        {hops.map((h, i) => (
          <div key={i} className="flex items-start gap-3 rounded-xl border border-border bg-surface p-3 shadow-card">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[11px] font-semibold">{i + 1}</span>
            <span className={clsx("shrink-0 rounded px-2 py-0.5 font-mono text-[12px] font-semibold", h.error ? "bg-bad text-white" : h.status >= 400 ? "bg-bad/15 text-bad" : h.status >= 300 ? "bg-warn/15 text-warn" : "bg-ok/15 text-ok")}>{h.error ? "ERR" : h.status}</span>
            <div className="min-w-0 flex-1">
              <div className="font-mono text-[12.5px] break-all">{h.url}</div>
              {h.location && <div className="mt-0.5 flex items-center gap-1 font-mono text-[11.5px] break-all text-muted"><ArrowRight className="h-3 w-3 shrink-0" />{h.location}</div>}
              {h.error && <div className="text-[12px] text-bad">{h.error}</div>}
              {h.url.startsWith("http:") && hops[i + 1]?.url?.startsWith("https:") && <div className="text-[11px] text-ok">Upgrades to HTTPS</div>}
            </div>
            <span className="shrink-0 text-[11px] text-faint">{h.ms} ms{h.server ? ` · ${h.server}` : ""}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
