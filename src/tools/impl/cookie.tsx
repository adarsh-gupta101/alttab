"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { Pane, TextArea } from "@/components/ui/kit";

const SAMPLE = `Set-Cookie: session=eyJ1aWQiOjQyfQ%3D%3D; Path=/; Domain=.example.com; Expires=Wed, 31 Dec 2026 23:59:59 GMT; HttpOnly; Secure; SameSite=Lax
Set-Cookie: theme=dark; Max-Age=31536000; Path=/
Set-Cookie: tracker=abc123; SameSite=None
Cookie: session=eyJ1aWQiOjQyfQ%3D%3D; theme=dark; _ga=GA1.2.123456.1733100000`;

interface Parsed {
  kind: "set" | "cookie";
  name: string;
  value: string;
  decoded: string;
  attrs: Record<string, string | true>;
  warnings: string[];
}

function parse(text: string): Parsed[] {
  const out: Parsed[] = [];
  for (const raw of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const isSet = /^set-cookie:/i.test(raw) || (!/^cookie:/i.test(raw) && /;\s*(path|expires|max-age|domain|secure|httponly|samesite)/i.test(raw));
    const line = raw.replace(/^(set-)?cookie:\s*/i, "");
    if (!isSet) {
      for (const pair of line.split(/;\s*/).filter(Boolean)) {
        const i = pair.indexOf("=");
        const value = pair.slice(i + 1);
        let decoded = value;
        try { decoded = decodeURIComponent(value); } catch {}
        out.push({ kind: "cookie", name: pair.slice(0, i), value, decoded, attrs: {}, warnings: [] });
      }
      continue;
    }
    const [first, ...rest] = line.split(/;\s*/);
    const i = first.indexOf("=");
    const name = first.slice(0, i).trim();
    const value = first.slice(i + 1).trim().replace(/^"|"$/g, "");
    let decoded = value;
    try { decoded = decodeURIComponent(value); } catch {}
    const attrs: Record<string, string | true> = {};
    for (const a of rest) {
      const j = a.indexOf("=");
      if (j < 0) attrs[a.trim().toLowerCase()] = true;
      else attrs[a.slice(0, j).trim().toLowerCase()] = a.slice(j + 1).trim();
    }
    const w: string[] = [];
    const ss = String(attrs.samesite ?? "").toLowerCase();
    if (ss === "none" && !attrs.secure) w.push("SameSite=None requires Secure; browsers will reject this cookie.");
    if (!attrs.samesite) w.push("No SameSite: browsers default to Lax.");
    if (/sess|token|auth|sid|jwt/i.test(name) && !attrs.httponly) w.push("Looks like a session cookie but isn't HttpOnly, so JavaScript (and XSS) can read it.");
    if (/sess|token|auth|sid|jwt/i.test(name) && !attrs.secure) w.push("Session-like cookie without Secure can be sent over plain HTTP.");
    if (name.startsWith("__Host-") && (!attrs.secure || attrs.domain || attrs.path !== "/")) w.push("__Host- cookies must be Secure, have Path=/ and no Domain.");
    if (name.startsWith("__Secure-") && !attrs.secure) w.push("__Secure- cookies must be Secure.");
    if (value.length > 4000) w.push("Value is close to the ~4 KB per-cookie limit.");
    out.push({ kind: "set", name, value, decoded, attrs, warnings: w });
  }
  return out;
}

function expiry(a: Record<string, string | true>) {
  if (a["max-age"]) {
    const s = Number(a["max-age"]);
    return s <= 0 ? "Deleted immediately (Max-Age ≤ 0)" : `In ${s >= 86400 ? `${Math.round(s / 86400)} days` : `${Math.round(s / 60)} minutes`} (Max-Age wins over Expires)`;
  }
  if (a.expires) {
    const d = new Date(String(a.expires));
    return isNaN(d.getTime()) ? `Invalid date: ${a.expires}` : `${d.toLocaleString()}${d < new Date() ? " (already expired)" : ""}`;
  }
  return "Session cookie (deleted when the browser closes)";
}

export default function Cookie() {
  const [text, setText] = usePref("cookie:text", SAMPLE);
  const cookies = useMemo(() => parse(text), [text]);
  return (
    <div className="space-y-4">
      <Pane title="Cookie or Set-Cookie headers (one per line)"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={6} className="break-all" /></Pane>
      <div className="grid gap-3 lg:grid-cols-2">
        {cookies.map((c, i) => (
          <div key={i} className={clsx("rounded-xl border bg-surface p-4 shadow-card", c.warnings.length ? "border-warn/40" : "border-border")}>
            <div className="flex items-baseline justify-between gap-2">
              <code className="font-mono text-[14px] font-semibold">{c.name}</code>
              <span className="text-[11px] text-faint">{c.kind === "set" ? "Set-Cookie" : "Cookie"}</span>
            </div>
            <p className="mt-1 font-mono text-[12.5px] break-all text-muted">{c.decoded}</p>
            {c.decoded !== c.value && <p className="font-mono text-[11px] break-all text-faint">raw: {c.value}</p>}
            {c.kind === "set" && (
              <>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {["secure", "httponly"].map((f) => <span key={f} className={clsx("rounded px-1.5 py-0.5 text-[11px] font-medium", c.attrs[f] ? "bg-ok/15 text-ok" : "bg-surface-3 text-faint line-through")}>{f === "httponly" ? "HttpOnly" : "Secure"}</span>)}
                  <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[11px]">SameSite={String(c.attrs.samesite ?? "Lax (default)")}</span>
                  {c.attrs.domain && <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[11px]">Domain={String(c.attrs.domain)}</span>}
                  <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[11px]">Path={String(c.attrs.path ?? "(request path)")}</span>
                  {c.attrs.partitioned && <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[11px]">Partitioned</span>}
                </div>
                <p className="mt-2 text-[12px] text-muted">Expires: {expiry(c.attrs)}</p>
                {c.warnings.map((w) => <p key={w} className="mt-1 text-[12px] text-warn">⚠ {w}</p>)}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
