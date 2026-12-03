"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, CopyButton, DownloadButton, Pane, Select, Status, TextArea, TextInput } from "@/components/ui/kit";

const SAMPLE = `User-agent: *
Disallow: /admin/
Disallow: /cart
Allow: /admin/public/
Disallow: /*.pdf$

User-agent: GPTBot
Disallow: /

Sitemap: https://example.com/sitemap.xml`;

interface Rule {
  allow: boolean;
  path: string;
  line: number;
}

function parseRobots(txt: string) {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let cur: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;
  txt.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (!m) return;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (key === "allow" || key === "disallow")) cur.rules.push({ allow: key === "allow", path: val, line: i + 1 });
    }
  });
  return groups;
}

function toRegex(path: string) {
  const anchored = path.endsWith("$");
  const body = (anchored ? path.slice(0, -1) : path).replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + body + (anchored ? "$" : ""));
}

function test(txt: string, url: string, agent: string) {
  const groups = parseRobots(txt);
  const ua = agent.toLowerCase();
  let group = groups.find((g) => g.agents.some((a) => a !== "*" && ua.includes(a)));
  group ??= groups.find((g) => g.agents.includes("*"));
  if (!group) return { allowed: true, why: "No group applies to this user agent, so everything is allowed." };
  let path = url;
  try {
    const u = new URL(url, "https://example.com");
    path = u.pathname + u.search;
  } catch {}
  const matches = group.rules.filter((r) => r.path && toRegex(r.path).test(path));
  if (!matches.length) return { allowed: true, why: `No rule in the “${group.agents.join(", ")}” group matches ${path}.`, group };
  // Longest match wins; on a tie, Allow wins (Google's behaviour).
  const best = matches.sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return { allowed: best.allow, why: `Line ${best.line}: “${best.allow ? "Allow" : "Disallow"}: ${best.path}” is the most specific matching rule.`, group, best };
}

function Tester() {
  const [txt, setTxt] = usePref("robots:txt", SAMPLE);
  const [urls, setUrls] = usePref("robots:urls", "/\n/admin/settings\n/admin/public/logo.png\n/files/report.pdf\n/cart?id=3");
  const [agent, setAgent] = useState("Googlebot");
  const rows = urls.split("\n").filter(Boolean).map((u) => ({ u, ...test(txt, u.trim(), agent) }));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Pane title="robots.txt" bodyClassName="h-[420px] overflow-auto">
        <CodeEditor value={txt} onChange={setTxt} minHeight="420px" />
      </Pane>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Select label="User agent" value={agent} onChange={setAgent} options={["Googlebot", "Bingbot", "GPTBot", "DuckDuckBot", "Applebot", "facebookexternalhit", "AnyOtherBot"].map((a) => [a, a] as [string, string])} />
        </div>
        <Pane title="URLs or paths to test (one per line)">
          <TextArea value={urls} onChange={(e) => setUrls(e.target.value)} rows={5} />
        </Pane>
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className={`rounded-xl border p-3 text-[13px] ${r.allowed ? "border-ok/30 bg-ok/8" : "border-bad/30 bg-bad/8"}`}>
              <div className="flex justify-between font-mono">
                <span>{r.u}</span>
                <span className={`font-semibold ${r.allowed ? "text-ok" : "text-bad"}`}>{r.allowed ? "ALLOWED" : "BLOCKED"}</span>
              </div>
              <p className="mt-1 text-[12px] text-muted">{r.why}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface Group {
  agent: string;
  disallow: string;
  allow: string;
  delay: string;
}

function Generator() {
  const [groups, setGroups] = useState<Group[]>([
    { agent: "*", disallow: "/admin/\n/api/\n/cart", allow: "/api/public/", delay: "" },
    { agent: "GPTBot", disallow: "/", allow: "", delay: "" },
  ]);
  const [sitemaps, setSitemaps] = useState("https://example.com/sitemap.xml");
  const [host, setHost] = useState("");
  const out = useMemo(() => {
    const parts = groups.map((g) =>
      [
        `User-agent: ${g.agent || "*"}`,
        ...g.allow.split("\n").filter(Boolean).map((p) => `Allow: ${p.trim()}`),
        ...g.disallow.split("\n").filter(Boolean).map((p) => `Disallow: ${p.trim()}`),
        ...(g.delay ? [`Crawl-delay: ${g.delay}`] : []),
        ...(g.disallow.trim() || g.allow.trim() ? [] : ["Disallow:"]),
      ].join("\n"),
    );
    const tail = [...sitemaps.split("\n").filter(Boolean).map((s) => `Sitemap: ${s.trim()}`), ...(host ? [`Host: ${host}`] : [])];
    return parts.join("\n\n") + (tail.length ? "\n\n" + tail.join("\n") : "") + "\n";
  }, [groups, sitemaps, host]);
  const set = (i: number, k: keyof Group, v: string) => setGroups(groups.map((g, j) => (j === i ? { ...g, [k]: v } : g)));
  const presets: [string, Group[]][] = [
    ["Allow everything", [{ agent: "*", disallow: "", allow: "", delay: "" }]],
    ["Block everything", [{ agent: "*", disallow: "/", allow: "", delay: "" }]],
    ["Block AI crawlers", ["GPTBot", "ChatGPT-User", "CCBot", "Google-Extended", "anthropic-ai", "ClaudeBot", "PerplexityBot", "Bytespider"].map((a) => ({ agent: a, disallow: "/", allow: "", delay: "" }))],
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {presets.map(([n, g]) => (
            <Button key={n} size="sm" onClick={() => setGroups(g)}>{n}</Button>
          ))}
        </div>
        {groups.map((g, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-border bg-surface p-3 shadow-card">
            <div className="flex items-center gap-2">
              <TextInput value={g.agent} onChange={(e) => set(i, "agent", e.target.value)} placeholder="User-agent" className="flex-1 font-mono" />
              <TextInput value={g.delay} onChange={(e) => set(i, "delay", e.target.value)} placeholder="Crawl-delay" className="w-28" />
              <Button size="sm" variant="ghost" onClick={() => setGroups(groups.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <textarea value={g.disallow} onChange={(e) => set(i, "disallow", e.target.value)} rows={3} placeholder="Disallow paths (one per line)" className="rounded-lg border border-border bg-surface-2 p-2 font-mono text-[12px] outline-none" />
              <textarea value={g.allow} onChange={(e) => set(i, "allow", e.target.value)} rows={3} placeholder="Allow paths (one per line)" className="rounded-lg border border-border bg-surface-2 p-2 font-mono text-[12px] outline-none" />
            </div>
          </div>
        ))}
        <Button size="sm" onClick={() => setGroups([...groups, { agent: "", disallow: "", allow: "", delay: "" }])}><Plus className="h-3.5 w-3.5" /> Add user-agent group</Button>
        <textarea value={sitemaps} onChange={(e) => setSitemaps(e.target.value)} rows={2} placeholder="Sitemap URLs (one per line)" className="w-full rounded-lg border border-border bg-surface p-2 font-mono text-[12px] outline-none" />
        <TextInput value={host} onChange={(e) => setHost(e.target.value)} placeholder="Host (optional, Yandex only)" className="w-full" />
      </div>
      <Pane title="robots.txt" actions={<><CopyButton text={out} /><DownloadButton data={out} filename="robots.txt" /></>}>
        <pre className="p-4 font-mono text-[13px] whitespace-pre-wrap">{out}</pre>
        <div className="px-4 pb-4"><Status kind="info">Upload it to the root of your site, e.g. https://example.com/robots.txt</Status></div>
      </Pane>
    </div>
  );
}

export default function Robots({ preset }: ToolProps) {
  return preset?.mode === "generate" ? <Generator /> : <Tester />;
}
