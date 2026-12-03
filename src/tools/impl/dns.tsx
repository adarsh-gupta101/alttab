"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { Loader2, Search } from "lucide-react";
import type { ToolProps } from "..";
import { edge } from "@/lib/edge";
import { Button, CopyButton, Pane, Segmented, Status, TextInput } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Kind = "any" | "MX" | "spf" | "dkim" | "dmarc";
type Answer = { name: string; type: number; TTL: number; data: string };
type Res = { Status: number; Answer?: Answer[]; Authority?: Answer[]; AD?: boolean; ms: number; queried: string; type: string };

const TYPE_NAMES: Record<number, string> = { 1: "A", 2: "NS", 5: "CNAME", 6: "SOA", 12: "PTR", 15: "MX", 16: "TXT", 28: "AAAA", 33: "SRV", 35: "NAPTR", 43: "DS", 48: "DNSKEY", 52: "TLSA", 64: "SVCB", 65: "HTTPS", 257: "CAA" };
const RCODE: Record<number, string> = { 0: "NOERROR", 1: "FORMERR", 2: "SERVFAIL", 3: "NXDOMAIN", 4: "NOTIMP", 5: "REFUSED" };
const ALL = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "CAA", "HTTPS"];
const unq = (s: string) => s.replace(/^"|"$/g, "").replace(/"\s*"/g, "");

export default function Dns({ preset }: ToolProps) {
  const kind = (preset?.kind as Kind) ?? "any";
  const [domain, setDomain] = useState("github.com");
  const [selector, setSelector] = useState("google");
  const [resolver, setResolver] = useState<"cloudflare" | "google" | "quad9">("cloudflare");
  const [types, setTypes] = useState<string[]>(kind === "any" ? ["A", "AAAA", "MX", "NS", "TXT"] : []);
  const [res, setRes] = useState<Record<string, Res | { error: string }>>({});
  const [busy, setBusy] = useState(false);
  const q = useCallback(async (name: string, type: string) => {
    try { return await edge<Res>(`dns?name=${encodeURIComponent(name)}&type=${type}&resolver=${resolver}`); } catch (e) { return { error: (e as Error).message }; }
  }, [resolver]);
  const run = useCallback(async () => {
    const d = domain.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!d) return;
    setBusy(true);
    setRes({});
    const jobs: [string, string, string][] = kind === "any" ? types.map((t) => [t, d, t]) : kind === "MX" ? [["MX", d, "MX"]] : kind === "spf" ? [["TXT", d, "TXT"]] : kind === "dmarc" ? [["DMARC", `_dmarc.${d}`, "TXT"]] : selector.split(/[\s,]+/).filter(Boolean).map((s) => [`DKIM ${s}`, `${s}._domainkey.${d}`, "TXT"] as [string, string, string]);
    const out: Record<string, Res | { error: string }> = {};
    await Promise.all(jobs.map(async ([k, n, t]) => { out[k] = await q(n, t); }));
    // MX: also resolve the mail hosts
    if (kind === "MX") {
      const mx = out.MX as Res;
      if (mx.Answer) await Promise.all(mx.Answer.filter((a) => a.type === 15).slice(0, 6).map(async (a) => { const host = a.data.split(" ")[1]?.replace(/\.$/, ""); if (host) out[`A ${host}`] = await q(host, "A"); }));
    }
    setRes(out);
    setBusy(false);
  }, [domain, kind, types, selector, q]);
  useEffect(() => { run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const firstErr = Object.values(res).find((r): r is { error: string } => "error" in r);
  return (
    <div className="space-y-4">
      <form onSubmit={(e) => { e.preventDefault(); run(); }} className="flex flex-wrap gap-2">
        <TextInput value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.com" className="!h-11 min-w-60 flex-1 font-mono" />
        {kind === "dkim" && <TextInput value={selector} onChange={(e) => setSelector(e.target.value)} placeholder="selector(s): google, selector1, k1" className="!h-11 w-64 font-mono" />}
        <Button variant="primary" type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Look up</Button>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={resolver} onChange={setResolver} size="sm" options={[["cloudflare", "Cloudflare 1.1.1.1"], ["google", "Google 8.8.8.8"], ["quad9", "Quad9"]]} />
        {kind === "any" && <div className="flex flex-wrap gap-1">{ALL.map((t) => <button key={t} onClick={() => setTypes(types.includes(t) ? types.filter((x) => x !== t) : [...types, t])} className={clsx("rounded-md border px-2 py-0.5 font-mono text-[11.5px]", types.includes(t) ? "border-accent bg-accent-soft text-accent" : "border-border text-muted")}>{t}</button>)}</div>}
        {kind === "dkim" && <span className="text-[12px] text-faint">Common selectors: google, selector1/selector2 (Microsoft 365), k1 (Mailchimp), s1/s2 (SendGrid), default</span>}
      </div>
      {firstErr && <Status kind="error">{firstErr.error}</Status>}
      {kind === "spf" && res.TXT && !("error" in res.TXT) && <SpfView r={res.TXT} />}
      {kind === "dmarc" && res.DMARC && !("error" in res.DMARC) && <DmarcView r={res.DMARC} />}
      {kind === "dkim" && Object.entries(res).map(([k, r]) => !("error" in r) && <DkimView key={k} label={k} r={r} />)}
      {(kind === "any" || kind === "MX") && Object.entries(res).filter(([, r]) => !("error" in r)).map(([k, r]) => <RecordTable key={k} label={k} r={r as Res} />)}
    </div>
  );
}

function RecordTable({ label, r }: { label: string; r: Res }) {
  const ans = r.Answer ?? [];
  const sorted = label === "MX" ? [...ans].sort((a, b) => parseInt(a.data) - parseInt(b.data)) : ans;
  return (
    <Pane title={<span className="flex items-center gap-2"><span className="font-mono">{label}</span><span className="text-[11px] font-normal text-faint">{r.queried} · {RCODE[r.Status] ?? r.Status} · {r.ms} ms{r.AD ? " · DNSSEC ✓" : ""}</span></span>} actions={ans.length ? <CopyButton text={ans.map((a) => `${a.name}\t${a.TTL}\tIN\t${TYPE_NAMES[a.type] ?? a.type}\t${a.data}`).join("\n")} label="" /> : undefined}>
      {ans.length ? (
        <table className="w-full text-[12.5px]"><tbody>{sorted.map((a, i) => <tr key={i} className="border-b border-border last:border-0"><td className="w-16 px-3.5 py-1.5 font-mono text-[11px] text-accent">{TYPE_NAMES[a.type] ?? a.type}</td><td className="px-2 py-1.5 font-mono break-all">{a.data}</td><td className="w-28 px-3 text-right text-[11px] text-faint">TTL {a.TTL}s</td></tr>)}</tbody></table>
      ) : <p className="p-3.5 text-[12.5px] text-faint">{r.Status === 3 ? "Domain does not exist (NXDOMAIN)." : "No records of this type."}</p>}
    </Pane>
  );
}

function Check({ ok, warn, children }: { ok: boolean; warn?: boolean; children: React.ReactNode }) {
  return <li className="flex gap-2 text-[13px]"><span className={ok ? "text-ok" : warn ? "text-warn" : "text-bad"}>{ok ? "✓" : warn ? "!" : "✗"}</span><span>{children}</span></li>;
}

function SpfView({ r }: { r: Res }) {
  const spfs = (r.Answer ?? []).map((a) => unq(a.data)).filter((t) => /^v=spf1\b/i.test(t));
  const spf = spfs[0];
  if (!spf) return <Status kind="error">No SPF record (TXT starting with v=spf1) found. Receivers can&apos;t verify who may send mail for this domain.</Status>;
  const terms = spf.split(/\s+/).slice(1);
  const lookups = terms.filter((t) => /^[+~?-]?(include|a|mx|ptr|exists|redirect)\b/i.test(t)).length;
  const all = terms.find((t) => /^[+~?-]?all$/i.test(t));
  return (
    <div className="space-y-3">
      <Pane title="SPF record" actions={<CopyButton text={spf} />}><p className="p-3.5 font-mono text-[13px] break-all">{spf}</p></Pane>
      <Pane title="Checks"><ul className="space-y-1.5 p-3.5">
        <Check ok={spfs.length === 1}>{spfs.length === 1 ? "Exactly one SPF record" : `${spfs.length} SPF records: multiple records make SPF fail (permerror)`}</Check>
        <Check ok={lookups <= 10} warn={lookups > 8 && lookups <= 10}>{lookups} DNS-lookup mechanisms (limit is 10, not counting nested includes)</Check>
        <Check ok={!!all && /^[-~]all$/i.test(all)} warn={all === "?all"}>{all ? `Ends with ${all}: ${all.startsWith("-") ? "hard fail for unlisted senders" : all.startsWith("~") ? "soft fail (mark as suspicious)" : all.startsWith("+") ? "allows ANY sender, which is dangerous" : "neutral (no protection)"}` : "No “all” mechanism: unlisted senders aren't rejected"}</Check>
        <Check ok={!terms.some((t) => /^[+]?ptr/i.test(t))}>{terms.some((t) => /ptr/i.test(t)) ? "Uses ptr, which is deprecated and slow" : "No deprecated ptr mechanism"}</Check>
        <Check ok={spf.length <= 255} warn>{spf.length} characters{spf.length > 255 ? " (needs to be split into multiple strings)" : ""}</Check>
      </ul></Pane>
      <Pane title="Mechanisms"><ul className="divide-y divide-border text-[12.5px]">{terms.map((t, i) => { const q = /^[+~?-]/.test(t) ? t[0] : "+"; const body = t.replace(/^[+~?-]/, ""); return <li key={i} className="flex gap-3 px-3.5 py-1.5"><span className="w-14 font-mono text-faint">{{ "+": "pass", "-": "fail", "~": "softfail", "?": "neutral" }[q]}</span><span className="font-mono">{body}</span><span className="ml-auto text-muted">{/^include:/.test(body) ? "authorise another domain's senders" : /^ip4:|^ip6:/.test(body) ? "authorise an IP range" : /^a\b/.test(body) ? "the domain's A/AAAA hosts" : /^mx\b/.test(body) ? "the domain's MX hosts" : /^redirect=/.test(body) ? "use another domain's SPF" : /^all$/.test(body) ? "everything else" : ""}</span></li>; })}</ul></Pane>
    </div>
  );
}

function DmarcView({ r }: { r: Res }) {
  const rec = (r.Answer ?? []).map((a) => unq(a.data)).find((t) => /^v=DMARC1/i.test(t));
  if (!rec) return <Status kind="error">No DMARC record at _dmarc.{r.queried.replace(/^_dmarc\./, "")}. Add one, starting with <code>v=DMARC1; p=none; rua=mailto:…</code> to collect reports.</Status>;
  const tags = Object.fromEntries(rec.split(";").map((p) => p.trim()).filter(Boolean).map((p) => { const i = p.indexOf("="); return [p.slice(0, i).trim().toLowerCase(), p.slice(i + 1).trim()]; }));
  const DESC: Record<string, string> = { v: "Version", p: "Policy for the domain", sp: "Policy for subdomains", pct: "Percent of mail the policy applies to", rua: "Aggregate report recipients", ruf: "Forensic report recipients", adkim: "DKIM alignment (r=relaxed, s=strict)", aspf: "SPF alignment (r=relaxed, s=strict)", fo: "Failure reporting options", ri: "Report interval (seconds)" };
  return (
    <div className="space-y-3">
      <Pane title="DMARC record" actions={<CopyButton text={rec} />}><p className="p-3.5 font-mono text-[13px] break-all">{rec}</p></Pane>
      <Pane title="Checks"><ul className="space-y-1.5 p-3.5">
        <Check ok={tags.p === "reject" || tags.p === "quarantine"} warn={tags.p === "none"}>Policy p={tags.p ?? "?"}: {tags.p === "reject" ? "spoofed mail is rejected" : tags.p === "quarantine" ? "spoofed mail goes to spam" : "monitoring only, spoofed mail is still delivered"}</Check>
        <Check ok={!tags.pct || tags.pct === "100"} warn>{tags.pct ? `Applies to ${tags.pct}% of mail` : "Applies to 100% of mail"}</Check>
        <Check ok={!!tags.rua} warn>{tags.rua ? `Aggregate reports go to ${tags.rua}` : "No rua= address, so you won't receive reports"}</Check>
        {tags.sp && <Check ok={tags.sp !== "none"} warn>Subdomain policy sp={tags.sp}</Check>}
      </ul></Pane>
      <Pane title="Tags"><table className="w-full text-[12.5px]"><tbody>{Object.entries(tags).map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-16 px-3.5 py-1.5 font-mono font-semibold">{k}</td><td className="px-2 font-mono break-all">{v}</td><td className="px-3 text-muted">{DESC[k] ?? ""}</td></tr>)}</tbody></table></Pane>
    </div>
  );
}

function DkimView({ label, r }: { label: string; r: Res }) {
  const txt = (r.Answer ?? []).filter((a) => a.type === 16).map((a) => unq(a.data)).join("");
  const cname = (r.Answer ?? []).find((a) => a.type === 5)?.data;
  if (!txt) return <Pane title={label}><p className="p-3.5 text-[13px] text-bad">No DKIM key at {r.queried}{cname ? ` (CNAME → ${cname})` : ""}. Check the selector name in a message&apos;s DKIM-Signature header (s=…).</p></Pane>;
  const tags = Object.fromEntries(txt.split(";").map((p) => p.trim()).filter(Boolean).map((p) => { const i = p.indexOf("="); return [p.slice(0, i).trim(), p.slice(i + 1).replace(/\s/g, "")]; }));
  const bits = tags.p ? Math.round((tags.p.length * 6) / 8 / 1.1) * 8 : 0;
  const approx = bits > 3500 ? 4096 : bits > 1700 ? 2048 : bits > 800 ? 1024 : bits;
  return (
    <Pane title={<span className="font-mono">{label} <span className="text-[11px] font-normal text-faint">{r.queried}</span></span>} actions={<CopyButton text={txt} />}>
      <ul className="space-y-1.5 p-3.5">
        <Check ok={!!tags.p}>{tags.p ? `Public key present (~${approx}-bit ${tags.k ?? "rsa"})` : "Empty p= means this key has been revoked"}</Check>
        {tags.p && (tags.k ?? "rsa") === "rsa" && <Check ok={approx >= 2048} warn={approx === 1024}>{approx >= 2048 ? "Key length is strong" : "1024-bit keys are considered weak; rotate to 2048"}</Check>}
        {tags.t && <Check ok={!tags.t.includes("y")} warn>Flags t={tags.t}{tags.t.includes("y") ? " (testing mode)" : ""}</Check>}
      </ul>
      <p className="border-t border-border p-3.5 font-mono text-[11.5px] break-all text-muted">{txt}</p>
    </Pane>
  );
}
