"use client";

import { useCallback, useState } from "react";
import clsx from "clsx";
import { Select, TextInput } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";
import { usePref } from "@/lib/storage";

type Style = "label" | "partial" | "consistent";

interface Rule {
  id: string;
  label: string;
  re: RegExp;
  tag: string;
  on: boolean;
  /** Optional validator to cut false positives (e.g. Luhn for cards). */
  valid?: (m: string) => boolean;
  /** How to partially mask (default: keep last 4). */
  partial?: (m: string) => string;
}

function luhn(num: string) {
  const d = num.replace(/\D/g, "");
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = +d[d.length - 1 - i];
    if (i % 2) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

const keepLast = (n: number) => (m: string) => m.replace(/[A-Za-z0-9]/g, (c, i: number) => (i >= m.length - n ? c : "•"));

const RULES: Rule[] = [
  { id: "privkey", label: "Private keys", tag: "PRIVATE_KEY", on: true, re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
  { id: "jwt", label: "JWTs", tag: "JWT", on: true, re: /\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}\b/g, partial: (m) => m.slice(0, 10) + "…" },
  { id: "bearer", label: "Bearer / Basic auth", tag: "AUTH", on: true, re: /\b(?:Bearer|Basic|Token)\s+[A-Za-z0-9._~+/=-]{8,}/gi, partial: (m) => m.split(/\s+/)[0] + " ••••" },
  { id: "apikey", label: "Cloud & API keys", tag: "API_KEY", on: true, re: /\b(?:AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,}|xox[abposr]-[A-Za-z0-9-]{10,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|rk_(?:live|test)_[A-Za-z0-9]{16,}|pk_(?:live|test)_[A-Za-z0-9]{16,}|SG\.[\w-]{22}\.[\w-]{43}|npm_[A-Za-z0-9]{36})\b/g, partial: (m) => m.slice(0, 6) + "••••" + m.slice(-2) },
  { id: "secretkv", label: "password= / secret= / token=", tag: "SECRET", on: true, re: /\b((?:pass(?:word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|client[_-]?secret|auth)["']?\s*[:=]\s*["']?)([^\s"',;&]{3,})/gi },
  { id: "urlcred", label: "Credentials in URLs", tag: "URL_CREDENTIALS", on: true, re: /(?<=:\/\/)[^\s/:@]+:[^\s/@]+(?=@)/g },
  { id: "card", label: "Card numbers (Luhn-checked)", tag: "CARD", on: true, re: /\b(?:\d[ -]?){12,18}\d\b/g, valid: luhn, partial: keepLast(4) },
  { id: "email", label: "Email addresses", tag: "EMAIL", on: true, re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, partial: (m) => m[0] + "•••@" + m.split("@")[1] },
  { id: "iban", label: "IBANs", tag: "IBAN", on: true, re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, partial: keepLast(4) },
  { id: "aadhaar", label: "Aadhaar numbers", tag: "AADHAAR", on: true, re: /\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/g, partial: keepLast(4) },
  { id: "pan", label: "PAN (India)", tag: "PAN", on: true, re: /\b[A-Z]{5}\d{4}[A-Z]\b/g, partial: keepLast(2) },
  { id: "ssn", label: "US SSNs", tag: "SSN", on: true, re: /\b\d{3}-\d{2}-\d{4}\b/g, partial: keepLast(4) },
  { id: "phone", label: "Phone numbers", tag: "PHONE", on: true, re: /(?<![\w.])(?:\+\d{1,3}[\s-]?)?(?:\(\d{2,4}\)[\s-]?)?\d{3,5}[\s-]?\d{3,4}[\s-]?\d{3,4}(?![\w.])/g, valid: (m) => { const d = m.replace(/\D/g, ""); return d.length >= 10 && d.length <= 15 && !/^(\d)\1+$/.test(d); }, partial: keepLast(3) },
  { id: "account", label: "Account numbers (9-18 digits)", tag: "ACCOUNT", on: false, re: /\b\d{9,18}\b/g, partial: keepLast(4) },
  { id: "ipv4", label: "IPv4 addresses", tag: "IP", on: true, re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, partial: (m) => m.split(".").slice(0, 2).join(".") + ".x.x" },
  { id: "ipv6", label: "IPv6 addresses", tag: "IPV6", on: true, re: /\b(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}\b/gi },
  { id: "mac", label: "MAC addresses", tag: "MAC", on: false, re: /\b(?:[0-9A-F]{2}[:-]){5}[0-9A-F]{2}\b/gi },
  { id: "uuid", label: "UUIDs", tag: "UUID", on: false, re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, partial: (m) => m.slice(0, 8) + "-…" },
];

const SAMPLE = `2026-12-02 09:31:07.412 INFO  [http-nio-8080-exec-4] c.a.payments.CheckoutController - POST /api/checkout user=ada.lovelace@example.com phone=+91 98765 43210 ip=203.0.113.42
2026-12-02 09:31:07.415 DEBUG [http-nio-8080-exec-4] c.a.payments.GatewayClient - Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhZGEiLCJyb2xlIjoiYWRtaW4ifQ.Qm9ndXNTaWduYXR1cmVGb3JEZW1v
2026-12-02 09:31:07.420 INFO  [http-nio-8080-exec-4] c.a.payments.GatewayClient - charging card 4111 1111 1111 1111 exp 12/29 amount=4999 currency=INR pan=ABCDE1234F
2026-12-02 09:31:07.501 WARN  [http-nio-8080-exec-4] c.a.payments.GatewayClient - retrying with key ${"sk_"}live_51HxAbCdEfGhIjKlMnOpQrSt db=postgres://app:Sup3rS3cret@10.0.4.12:5432/payments
2026-12-02 09:31:07.733 ERROR [http-nio-8080-exec-4] c.a.payments.CheckoutController - refund failed for IBAN DE89 3704 0044 0532 0130 00, aadhaar 2345 6789 0123, password=hunter2`;

export default function LogRedact() {
  const [enabled, setEnabled] = usePref<string>("redact:rules", RULES.filter((r) => r.on).map((r) => r.id).join(","));
  const [style, setStyle] = usePref<Style>("redact:style", "label");
  const [custom, setCustom] = usePref("redact:custom", "");
  const [stats, setStats] = useState<Record<string, number>>({});
  const on = new Set(enabled.split(",").filter(Boolean));

  const run = useCallback(
    (input: string) => {
      const active = RULES.filter((r) => on.has(r.id));
      let customRe: RegExp | null = null;
      if (custom.trim()) {
        try {
          customRe = new RegExp(custom, "g");
        } catch {
          throw new Error("Your custom pattern is not a valid regular expression.");
        }
      }
      const counts: Record<string, number> = {};
      const seen = new Map<string, string>();
      const perTag: Record<string, number> = {};
      const replaceWith = (rule: { tag: string; partial?: (m: string) => string }, m: string) => {
        if (style === "partial") return rule.partial ? rule.partial(m) : `[${rule.tag}]`;
        if (style === "consistent") {
          const k = rule.tag + "\u0000" + m;
          if (!seen.has(k)) {
            perTag[rule.tag] = (perTag[rule.tag] ?? 0) + 1;
            seen.set(k, `<${rule.tag}_${perTag[rule.tag]}>`);
          }
          return seen.get(k)!;
        }
        return `[${rule.tag}]`;
      };
      let out = input;
      for (const rule of active) {
        out = out.replace(rule.re, (...args) => {
          const m = args[0] as string;
          if (rule.id === "secretkv") {
            const [, prefix, value] = args as string[];
            if (/^\[[A-Z_]+\]$|^<[A-Z_]+_\d+>$/.test(value)) return m;
            counts[rule.id] = (counts[rule.id] ?? 0) + 1;
            return prefix + replaceWith(rule, value);
          }
          if (/^\[[A-Z_]+\]$/.test(m)) return m;
          if (rule.valid && !rule.valid(m)) return m;
          counts[rule.id] = (counts[rule.id] ?? 0) + 1;
          return replaceWith(rule, m);
        });
      }
      if (customRe) {
        out = out.replace(customRe, (m) => {
          counts.custom = (counts.custom ?? 0) + 1;
          return replaceWith({ tag: "REDACTED" }, m);
        });
      }
      queueMicrotask(() => setStats(counts));
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      return {
        output: out,
        note: {
          kind: total ? ("ok" as const) : ("info" as const),
          text: total
            ? `${total} value${total > 1 ? "s" : ""} redacted: ${Object.entries(counts).map(([id, n]) => `${RULES.find((r) => r.id === id)?.label ?? "Custom pattern"} ×${n}`).join(" · ")}`
            : "Nothing sensitive found with the selected rules.",
        },
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled, style, custom],
  );

  function toggle(id: string) {
    const next = new Set(on);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setEnabled([...next].join(","));
  }

  return (
    <div>
      <div className="mb-4 rounded-xl border border-border bg-surface p-3.5 shadow-card">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Select label="Replace with" value={style} onChange={setStyle} options={[["label", "[EMAIL] labels"], ["partial", "Partial mask (••••1111)"], ["consistent", "Consistent tokens (<EMAIL_1>)"]]} />
          <label className="flex min-w-[260px] flex-1 items-center gap-2">
            <span className="text-[12px] font-medium whitespace-nowrap text-muted">Custom regex</span>
            <TextInput value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. ORD-\d{8} or customer_id=\w+" className="flex-1 font-mono" />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {RULES.map((r) => (
            <button
              key={r.id}
              onClick={() => toggle(r.id)}
              className={clsx("rounded-full border px-2.5 py-1 text-[12px] font-medium transition", on.has(r.id) ? "border-accent/40 bg-accent-soft text-fg" : "border-border text-faint hover:text-fg")}
            >
              {r.label}
              {stats[r.id] ? <span className="ml-1.5 rounded-full bg-accent px-1.5 text-[10.5px] text-accent-fg">{stats[r.id]}</span> : null}
            </button>
          ))}
        </div>
      </div>
      <Transform id="log-redact" sample={SAMPLE} run={run} inputTitle="Raw log" outputTitle="Redacted log" downloadName="redacted.log" accept=".log,.txt,.json,.csv" wrap />
      <p className="mt-3 text-xs text-faint">
        Redaction runs entirely in this tab. Pattern matching can miss unusual formats, so review the output before sharing it.
      </p>
    </div>
  );
}
