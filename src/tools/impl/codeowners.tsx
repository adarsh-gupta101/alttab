"use client";

import { useMemo, useState } from "react";
import picomatch from "picomatch";
import { Plus, Trash2, ArrowUp } from "lucide-react";
import { Button, CopyButton, DownloadButton, Pane, Segmented, Status, TextArea, TextInput } from "@/components/ui/kit";

type Rule = { pattern: string; owners: string; comment: string };
const INITIAL: Rule[] = [
  { pattern: "*", owners: "@alttab/core", comment: "Default owners" },
  { pattern: "/src/tools/impl/net*", owners: "@alttab/network", comment: "" },
  { pattern: "/functions/", owners: "@alttab/network @alttab/infra", comment: "Edge functions" },
  { pattern: "*.css", owners: "@alttab/design", comment: "" },
  { pattern: "/docs/", owners: "@alttab/docs", comment: "" },
  { pattern: "/.github/", owners: "@alttab/infra", comment: "CI & repo settings" },
  { pattern: "package.json", owners: "@alttab/core @ada", comment: "" },
];

/** Converts a CODEOWNERS (gitignore-style) pattern to a matcher. */
function matcher(p: string) {
  let g = p.trim();
  const anchored = g.startsWith("/") || (g.slice(0, -1).includes("/"));
  g = g.replace(/^\//, "");
  if (g.endsWith("/")) g += "**";
  else if (!/[*?[]/.test(g.split("/").pop()!)) g = `${g}{,/**}`;
  if (!anchored) g = `**/${g}`;
  return picomatch(g, { dot: true });
}

export default function Codeowners() {
  const [rules, setRules] = useState<Rule[]>(INITIAL);
  const [platform, setPlatform] = useState<"github" | "gitlab">("github");
  const [files, setFiles] = useState("src/tools/impl/net.tsx\nfunctions/api/dns.ts\nsrc/app/globals.css\ndocs/README.md\n.github/workflows/ci.yml\npackage.json\nsrc/lib/json.ts");
  const out = useMemo(() => {
    const w = Math.max(...rules.map((r) => r.pattern.length)) + 2;
    return [`# CODEOWNERS: the LAST matching pattern wins`, `# Docs: ${platform === "github" ? "https://docs.github.com/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners" : "https://docs.gitlab.com/ee/user/project/codeowners/"}`, "", ...rules.filter((r) => r.pattern.trim()).flatMap((r) => [...(r.comment ? [`# ${r.comment}`] : []), `${r.pattern.padEnd(w)}${r.owners}`])].join("\n") + "\n";
  }, [rules, platform]);
  const problems = rules.flatMap((r, i) => {
    const p: string[] = [];
    if (!r.owners.trim()) p.push(`Line ${i + 1}: no owners (removes ownership for ${r.pattern})`);
    for (const o of r.owners.split(/\s+/).filter(Boolean)) if (!/^@[\w.-]+(\/[\w.-]+)?$/.test(o) && !/^[^@\s]+@[^@\s]+\.\w+$/.test(o)) p.push(`Line ${i + 1}: “${o}” isn't @user, @org/team or an email`);
    if (/\\#|\*\*\*|^!/.test(r.pattern)) p.push(`Line ${i + 1}: “${r.pattern}” uses syntax CODEOWNERS doesn't support`);
    return p;
  });
  const tested = useMemo(() => files.split(/\r?\n/).filter(Boolean).map((f) => {
    let owner: Rule | null = null;
    let idx = -1;
    rules.forEach((r, i) => { try { if (r.pattern.trim() && matcher(r.pattern)(f.trim())) { owner = r; idx = i; } } catch { /* ignore bad pattern */ } });
    return { f, owner: owner as Rule | null, idx };
  }), [files, rules]);
  const upd = (i: number, k: keyof Rule, v: string) => setRules(rules.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex items-center gap-2"><Segmented value={platform} onChange={setPlatform} size="sm" options={[["github", "GitHub"], ["gitlab", "GitLab"]]} /><span className="text-[12px] text-faint">Save as .github/CODEOWNERS{platform === "gitlab" ? " (or root / docs/)" : ""}</span></div>
        <div className="space-y-2">
          {rules.map((r, i) => (
            <div key={i} className="flex items-center gap-2 rounded-xl border border-border bg-surface p-2">
              <span className="w-5 text-right text-[11px] text-faint">{i + 1}</span>
              <TextInput value={r.pattern} onChange={(e) => upd(i, "pattern", e.target.value)} placeholder="/src/api/" className="w-44 font-mono text-[12.5px]" />
              <TextInput value={r.owners} onChange={(e) => upd(i, "owners", e.target.value)} placeholder="@org/team @user" className="flex-1 font-mono text-[12.5px]" />
              <TextInput value={r.comment} onChange={(e) => upd(i, "comment", e.target.value)} placeholder="comment" className="w-32 text-[12px]" />
              <button disabled={!i} onClick={() => { const n = [...rules]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setRules(n); }} className="text-faint hover:text-fg disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
              <button onClick={() => setRules(rules.filter((_, j) => j !== i))} className="text-faint hover:text-bad"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          <Button size="sm" onClick={() => setRules([...rules, { pattern: "", owners: "", comment: "" }])}><Plus className="h-3.5 w-3.5" /> Rule</Button>
        </div>
        {problems.length > 0 && <Status kind="error">{problems.join(" · ")}</Status>}
        <Pane title="Test: who owns these paths?">
          <div className="grid gap-0 sm:grid-cols-2">
            <TextArea value={files} onChange={(e) => setFiles(e.target.value)} rows={8} className="border-r border-border" />
            <ul className="divide-y divide-border text-[12px]">{tested.map(({ f, owner, idx }) => <li key={f} className="px-3 py-1.5"><div className="truncate font-mono">{f}</div><div className={owner ? "text-accent" : "text-bad"}>{owner ? `${owner.owners} · rule ${idx + 1}` : "no owner"}</div></li>)}</ul>
          </div>
        </Pane>
      </div>
      <Pane title="CODEOWNERS" actions={<div className="flex gap-2"><CopyButton text={out} /><DownloadButton data={out} filename="CODEOWNERS" /></div>}><pre className="overflow-x-auto p-3.5 font-mono text-[12.5px]">{out}</pre></Pane>
    </div>
  );
}
