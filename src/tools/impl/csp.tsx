"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Segmented, TextArea, TextInput, Toggle } from "@/components/ui/kit";

const DIRECTIVES: [string, string][] = [
  ["default-src", "Fallback for the other fetch directives"], ["script-src", "JavaScript sources"], ["style-src", "CSS sources"], ["img-src", "Images"], ["font-src", "Fonts"], ["connect-src", "fetch / XHR / WebSocket targets"],
  ["media-src", "Audio and video"], ["frame-src", "Pages you can embed in iframes"], ["worker-src", "Web / service workers"], ["manifest-src", "Web app manifests"], ["object-src", "<object>/<embed> (set to 'none')"],
  ["base-uri", "Allowed <base> URLs"], ["form-action", "Where forms can submit"], ["frame-ancestors", "Who can embed YOUR page"],
];
const KEYWORDS = ["'self'", "'none'", "'unsafe-inline'", "'unsafe-eval'", "'strict-dynamic'", "'wasm-unsafe-eval'", "data:", "blob:", "https:"];

function Build() {
  const [d, setD] = useState<Record<string, string>>({
    "default-src": "'self'", "script-src": "'self' https://www.googletagmanager.com", "style-src": "'self' 'unsafe-inline'", "img-src": "'self' data: https:", "font-src": "'self' https://fonts.gstatic.com", "connect-src": "'self' https://api.example.com",
    "object-src": "'none'", "base-uri": "'self'", "form-action": "'self'", "frame-ancestors": "'none'",
  });
  const [upgrade, setUpgrade] = useState(true);
  const [reportOnly, setReportOnly] = useState(false);
  const [report, setReport] = useState("");
  const policy = [...DIRECTIVES.filter(([k]) => d[k]?.trim()).map(([k]) => `${k} ${d[k].trim()}`), ...(upgrade ? ["upgrade-insecure-requests"] : []), ...(report ? [`report-uri ${report}`] : [])].join("; ");
  const header = `${reportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy"}: ${policy}`;
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy.replace(/"/g, "&quot;")}">`;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div className="space-y-2">
        {DIRECTIVES.map(([k, help]) => (
          <div key={k} className="rounded-xl border border-border bg-surface p-2.5">
            <div className="flex items-baseline justify-between"><code className="font-mono text-[13px] font-semibold">{k}</code><span className="text-[11.5px] text-faint">{help}</span></div>
            <TextInput value={d[k] ?? ""} onChange={(e) => setD({ ...d, [k]: e.target.value })} placeholder="(not set)" className="mt-1.5 w-full font-mono !text-[12px]" />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {KEYWORDS.map((kw) => {
                const on = (d[k] ?? "").split(/\s+/).includes(kw);
                return <button key={kw} onClick={() => setD({ ...d, [k]: on ? (d[k] ?? "").split(/\s+/).filter((x) => x !== kw).join(" ") : `${d[k] ?? ""} ${kw}`.trim() })} className={clsx("rounded px-1.5 py-0.5 font-mono text-[10.5px]", on ? "bg-accent text-accent-fg" : "bg-surface-3 text-muted", /unsafe/.test(kw) && on && "!bg-warn !text-black")}>{kw}</button>;
              })}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-4 p-1">
          <Toggle checked={upgrade} onChange={setUpgrade} label="upgrade-insecure-requests" />
          <Toggle checked={reportOnly} onChange={setReportOnly} label="Report-only mode" />
        </div>
        <TextInput value={report} onChange={(e) => setReport(e.target.value)} placeholder="report-uri (optional)" className="w-full" />
      </div>
      <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        <Pane title="HTTP header" actions={<CopyButton text={header} />}><p className="p-3.5 font-mono text-[12px] break-all">{header}</p></Pane>
        <Pane title="<meta> tag (frame-ancestors and report-uri are ignored here)" actions={<CopyButton text={meta} />}><p className="p-3.5 font-mono text-[12px] break-all">{meta}</p></Pane>
        <Pane title="Evaluation"><Findings policy={policy} /></Pane>
      </div>
    </div>
  );
}

function evaluate(policy: string) {
  const dirs = new Map<string, string[]>();
  policy.split(";").map((p) => p.trim()).filter(Boolean).forEach((p) => {
    const [k, ...v] = p.split(/\s+/);
    dirs.set(k.toLowerCase(), v);
  });
  const out: { level: "high" | "medium" | "low" | "ok"; msg: string }[] = [];
  const script = dirs.get("script-src") ?? dirs.get("default-src");
  if (!script) out.push({ level: "high", msg: "No script-src or default-src: scripts can load from anywhere." });
  else {
    if (script.includes("'unsafe-inline'") && !script.some((s) => s.startsWith("'nonce-") || s.startsWith("'sha"))) out.push({ level: "high", msg: "script-src allows 'unsafe-inline': injected inline scripts (XSS) will run. Use nonces or hashes." });
    if (script.includes("'unsafe-eval'")) out.push({ level: "medium", msg: "script-src allows 'unsafe-eval' (eval, new Function)." });
    if (script.some((s) => s === "*" || s === "https:" || s === "http:")) out.push({ level: "high", msg: "script-src allows any host (* / https:), which an attacker can host scripts on." });
    if (script.some((s) => /cdn\.jsdelivr|unpkg\.com|cdnjs|googleapis\.com|storage\.googleapis/.test(s))) out.push({ level: "medium", msg: "script-src allows a public CDN that hosts arbitrary packages; this can be used to bypass the policy." });
    if (script.includes("'strict-dynamic'")) out.push({ level: "ok", msg: "'strict-dynamic' is used, which helps with nonce/hash-based policies." });
    if (script.some((s) => s.startsWith("'nonce-") || s.startsWith("'sha"))) out.push({ level: "ok", msg: "Nonces or hashes are in use." });
    if (script.some((s) => s.startsWith("http:"))) out.push({ level: "medium", msg: "script-src allows http: sources, which can be tampered with in transit." });
  }
  const obj = dirs.get("object-src") ?? dirs.get("default-src");
  if (!obj || !obj.includes("'none'")) out.push({ level: "medium", msg: "object-src isn't 'none'. Plugins (<object>, <embed>) can be abused." });
  if (!dirs.has("base-uri")) out.push({ level: "medium", msg: "No base-uri: an injected <base> tag can redirect relative script URLs." });
  if (!dirs.has("frame-ancestors")) out.push({ level: "low", msg: "No frame-ancestors: the page can be framed (clickjacking). Set 'none' or 'self'." });
  if (!dirs.has("form-action")) out.push({ level: "low", msg: "No form-action: forms can post anywhere." });
  if (!dirs.has("default-src")) out.push({ level: "low", msg: "No default-src fallback." });
  if ((dirs.get("default-src") ?? []).includes("*")) out.push({ level: "high", msg: "default-src * allows everything." });
  if (!dirs.has("upgrade-insecure-requests")) out.push({ level: "low", msg: "Consider upgrade-insecure-requests." });
  if (out.filter((o) => o.level !== "ok").length === 0) out.push({ level: "ok", msg: "No common weaknesses found." });
  return out;
}

function Findings({ policy }: { policy: string }) {
  const f = useMemo(() => evaluate(policy), [policy]);
  const ICON = { high: XCircle, medium: AlertTriangle, low: Info, ok: CheckCircle2 };
  return (
    <ul className="divide-y divide-border">
      {f.map((x, i) => {
        const I = ICON[x.level];
        return (
          <li key={i} className="flex gap-2.5 px-3.5 py-2 text-[13px]">
            <I className={clsx("mt-0.5 h-4 w-4 shrink-0", x.level === "high" ? "text-bad" : x.level === "medium" ? "text-warn" : x.level === "low" ? "text-faint" : "text-ok")} />
            <span><span className="mr-1.5 text-[10.5px] font-semibold uppercase text-muted">{x.level}</span>{x.msg}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Eval() {
  const [p, setP] = usePref("csp:eval", "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'; img-src *");
  const [view, setView] = useState<"findings" | "table">("findings");
  const parsed = p.replace(/^content-security-policy(-report-only)?:\s*/i, "");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Pane title="Paste a Content-Security-Policy"><TextArea value={p} onChange={(e) => setP(e.target.value)} rows={8} className="break-all" /></Pane>
      <div className="space-y-3">
        <Segmented value={view} onChange={setView} options={[["findings", "Findings"], ["table", "Directives"]]} />
        <Pane title={view === "findings" ? "Findings" : "Parsed"}>
          {view === "findings" ? <Findings policy={parsed} /> : (
            <table className="w-full text-[12.5px]"><tbody>{parsed.split(";").map((x) => x.trim()).filter(Boolean).map((x) => { const [k, ...v] = x.split(/\s+/); return <tr key={k} className="border-b border-border last:border-0"><td className="w-40 px-3.5 py-1.5 font-mono font-semibold">{k}</td><td className="px-3.5 py-1.5 font-mono">{v.map((s) => <span key={s} className={clsx("mr-1.5 inline-block", /unsafe|\*|https?:$/.test(s) && "text-bad")}>{s}</span>)}</td></tr>; })}</tbody></table>
          )}
        </Pane>
      </div>
    </div>
  );
}

export default function Csp({ preset }: ToolProps) {
  return preset?.mode === "eval" ? <Eval /> : <Build />;
}
