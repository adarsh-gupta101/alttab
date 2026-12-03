"use client";

import { useDeferredValue, useMemo } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { CopyButton, FileDrop, Pane, Status, TextArea } from "@/components/ui/kit";

const RULES: [string, RegExp, "critical" | "high" | "medium"][] = [
  ["AWS access key ID", /\b(AKIA|ASIA|AGPA|AIDA|AROA|ANPA|ANVA)[0-9A-Z]{16}\b/g, "critical"],
  ["AWS secret access key", /(?<=aws.{0,20}(secret|key).{0,5}['"=:\s]{1,4})[A-Za-z0-9/+=]{40}\b/gi, "critical"],
  ["GitHub token", /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/g, "critical"],
  ["GitLab token", /\bglpat-[A-Za-z0-9_-]{20}\b/g, "critical"],
  ["Stripe live key", /\b(sk|rk)_live_[A-Za-z0-9]{20,}\b/g, "critical"],
  ["Stripe test key", /\b(sk|rk|pk)_test_[A-Za-z0-9]{20,}\b/g, "medium"],
  ["Slack token", /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g, "high"],
  ["Slack webhook", /https:\/\/hooks\.slack\.com\/services\/T\w+\/B\w+\/\w+/g, "high"],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/g, "high"],
  ["Google OAuth client secret", /\bGOCSPX-[A-Za-z0-9_-]{28}\b/g, "high"],
  ["OpenAI / Anthropic-style API key", /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{32,}\b/g, "critical"],
  ["Twilio API key", /\bSK[0-9a-f]{32}\b/g, "high"],
  ["SendGrid API key", /\bSG\.[\w-]{22}\.[\w-]{43}\b/g, "high"],
  ["Mailgun key", /\bkey-[0-9a-f]{32}\b/g, "high"],
  ["npm token", /\bnpm_[A-Za-z0-9]{36}\b/g, "high"],
  ["PyPI token", /\bpypi-[A-Za-z0-9_-]{50,}\b/g, "high"],
  ["Discord bot token", /\b[MN][A-Za-z\d]{23,25}\.[\w-]{6}\.[\w-]{27,}\b/g, "high"],
  ["Telegram bot token", /\b\d{8,10}:AA[A-Za-z0-9_-]{33}\b/g, "high"],
  ["Shopify token", /\bshp(at|ca|pa|ss)_[a-fA-F0-9]{32}\b/g, "high"],
  ["Azure storage key", /AccountKey=[A-Za-z0-9+/]{86}==/g, "critical"],
  ["Private key block", /-----BEGIN (RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY( BLOCK)?-----/g, "critical"],
  ["JWT", /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}\b/g, "medium"],
  ["Database URL with password", /\b(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s:@/]+:[^\s@/]+@[^\s'"]+/g, "critical"],
  ["Basic auth in URL", /https?:\/\/[^\s:@/]+:[^\s@/]+@[^\s'"]+/g, "high"],
  ["Hard-coded password", /\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|client[_-]?secret)\b\s*[:=]\s*["'][^"'\s]{6,}["']/gi, "medium"],
  ["Generic high-entropy secret", /\b(?:secret|token|key)[\w-]*\s*[:=]\s*["']?([A-Za-z0-9+/_-]{32,})["']?/gi, "medium"],
];

const SAMPLE = `# config.py
DATABASE_URL = "postgres://admin:SuperSecret123@db.internal:5432/app"
AWS_ACCESS_KEY_ID = "${"AKIA"}IOSFODNN7EXAMPLE"
STRIPE_KEY = "${"sk_"}live_51HxAbCdEfGhIjKlMnOpQrStUv"
GITHUB_TOKEN = "${"ghp"}_1234567890abcdefghijklmnopqrstuvwxyzAB"
password = "hunter2hunter2"
DEBUG = True
`;

function entropy(s: string) {
  const f = new Map<string, number>();
  for (const c of s) f.set(c, (f.get(c) ?? 0) + 1);
  return [...f.values()].reduce((h, n) => h - (n / s.length) * Math.log2(n / s.length), 0);
}

export default function SecretScan() {
  const [text, setText] = usePref("secrets:text", SAMPLE);
  const d = useDeferredValue(text);
  const hits = useMemo(() => {
    const out: { rule: string; level: string; match: string; line: number; col: number }[] = [];
    const seen = new Set<string>();
    const lineStarts = [0];
    for (let i = 0; i < d.length; i++) if (d[i] === "\n") lineStarts.push(i + 1);
    const pos = (idx: number) => { let l = 0; while (l + 1 < lineStarts.length && lineStarts[l + 1] <= idx) l++; return { line: l + 1, col: idx - lineStarts[l] + 1 }; };
    for (const [rule, re, level] of RULES) {
      for (const m of d.matchAll(re)) {
        const val = m[1] ?? m[0];
        if (rule.startsWith("Generic") && entropy(val) < 3.5) continue;
        const key = `${m.index}:${val}`;
        if ([...seen].some((s) => s.startsWith(`${m.index}:`)) || seen.has(key)) continue;
        seen.add(key);
        out.push({ rule, level, match: m[0], ...pos(m.index ?? 0) });
      }
    }
    return out.sort((a, b) => a.line - b.line);
  }, [d]);
  const mask = (s: string) => (s.length <= 10 ? "•".repeat(s.length) : s.slice(0, 6) + "•".repeat(Math.min(20, s.length - 10)) + s.slice(-4));
  const redacted = useMemo(() => hits.reduce((t, h) => t.split(h.match).join(h.match.replace(/[A-Za-z0-9+/=_-]{8,}/g, "[REDACTED]")), d), [d, hits]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <Pane title="Code, config, logs or a diff"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={18} /></Pane>
        <FileDrop onFiles={async (f) => setText((await Promise.all(f.map(async (x) => `// ── ${x.name}\n${await x.text()}`))).join("\n\n"))} multiple className="!p-3"><p className="text-[12.5px]">…or drop files (.env, config, source, logs)</p></FileDrop>
      </div>
      <div className="space-y-3">
        {hits.length === 0 ? <Status kind="ok">No secrets found.</Status> : <Status kind="error">{hits.length} possible secret{hits.length > 1 ? "s" : ""} found. Rotate any real ones: removing them from code doesn&apos;t remove them from git history.</Status>}
        {hits.map((h, i) => (
          <div key={i} className="rounded-xl border border-border bg-surface p-3 text-[13px] shadow-card">
            <div className="flex items-center gap-2"><span className={clsx("rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase", h.level === "critical" ? "bg-bad text-white" : h.level === "high" ? "bg-bad/15 text-bad" : "bg-warn/15 text-warn")}>{h.level}</span><span className="font-medium">{h.rule}</span><span className="ml-auto font-mono text-[11px] text-faint">line {h.line}:{h.col}</span></div>
            <code className="mt-1 block font-mono text-[12px] break-all text-muted">{mask(h.match)}</code>
          </div>
        ))}
        {hits.length > 0 && <Pane title="Redacted copy" actions={<CopyButton text={redacted} />}><pre className="max-h-60 overflow-auto p-3 font-mono text-[11.5px]">{redacted}</pre></Pane>}
        <p className="text-xs text-faint">Scanned locally with 25+ provider patterns plus an entropy check. For repos, also run gitleaks or trufflehog in CI.</p>
      </div>
    </div>
  );
}
