"use client";

import { useCallback, useState } from "react";
import { Segmented, TextInput, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `a1b2c3d feat(network): add DNS lookup over DoH (#412)
e4f5a6b fix(json): keep key order when sorting is off
0c9d8e7 feat!: drop Node 18 support
b7c6d5e docs: explain CSP exceptions
9f8e7d6 perf(diff): 3x faster line diff on large inputs (#420)
1a2b3c4 chore(deps): bump mermaid to 11.4
5d6e7f8 fix(ssl): handle expired intermediate certs
7a8b9c0 refactor(ui): extract Pane component
3c4d5e6 feat(security): TOTP generator with QR codes
8e9f0a1 Merge pull request #421 from alttab/fix-ssl
2b3c4d5 revert: "feat(ui): animated sidebar"
6f7a8b9 fix: typo in README
BREAKING CHANGE: the /v1/convert endpoint was removed`;

const TYPES: Record<string, [string, number]> = {
  feat: ["✨ Features", 1], fix: ["🐛 Bug Fixes", 2], perf: ["⚡ Performance", 3], refactor: ["♻️ Refactoring", 5], docs: ["📝 Documentation", 6], test: ["✅ Tests", 7], build: ["📦 Build", 8], ci: ["👷 CI", 9], chore: ["🔧 Chores", 10], style: ["💄 Style", 11], revert: ["⏪ Reverts", 4],
};

export default function Changelog() {
  const [version, setVersion] = useState("2.4.0");
  const [repo, setRepo] = useState("https://github.com/alttab/alttab");
  const [fmt, setFmt] = useState<"keepachangelog" | "conventional" | "plain">("conventional");
  const [emoji, setEmoji] = useState(true);
  const [hideChores, setHideChores] = useState(true);
  const run = useCallback((input: string) => {
    const date = new Date().toISOString().slice(0, 10);
    const groups = new Map<string, string[]>();
    const breaking: string[] = [];
    let others = 0;
    for (const raw of input.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      if (/^BREAKING[ -]CHANGE:\s*/.test(line)) { breaking.push(line.replace(/^BREAKING[ -]CHANGE:\s*/, "")); continue; }
      const m = /^(?:([0-9a-f]{7,40})\s+)?(?:\*\s+|-\s+)?(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/.exec(line);
      if (!m) { if (!/^Merge (pull request|branch)/.test(line.replace(/^[0-9a-f]{7,40}\s+/, ""))) others++; continue; }
      const [, sha, type, scope, bang, subject] = m;
      const t = TYPES[type.toLowerCase()] ? type.toLowerCase() : "other";
      if (hideChores && ["chore", "style", "test", "ci", "build"].includes(t) && !bang) continue;
      const linked = repo ? subject.replace(/\(#(\d+)\)/g, `([#$1](${repo}/pull/$1))`) : subject;
      const entry = `${scope ? `**${scope}:** ` : ""}${linked}${sha ? (repo ? ` ([${sha.slice(0, 7)}](${repo}/commit/${sha}))` : ` (${sha.slice(0, 7)})`) : ""}`;
      if (bang) breaking.push(`${scope ? `**${scope}:** ` : ""}${subject}`);
      if (!groups.has(t)) groups.set(t, []);
      groups.get(t)!.push(entry);
    }
    const title = (t: string) => { const v = TYPES[t]?.[0] ?? "Other changes"; return emoji ? v : v.replace(/^\S+\s/, ""); };
    const order = [...groups.keys()].sort((a, b) => (TYPES[a]?.[1] ?? 99) - (TYPES[b]?.[1] ?? 99));
    const out: string[] = [];
    if (fmt === "keepachangelog") {
      const kac: Record<string, string> = { feat: "Added", fix: "Fixed", perf: "Changed", refactor: "Changed", revert: "Removed", docs: "Changed" };
      const kg = new Map<string, string[]>();
      for (const t of order) { const k = kac[t] ?? "Changed"; kg.set(k, [...(kg.get(k) ?? []), ...groups.get(t)!]); }
      out.push(`## [${version}] - ${date}`, "");
      if (breaking.length) out.push("### ⚠ BREAKING CHANGES", ...breaking.map((b) => `- ${b}`), "");
      for (const k of ["Added", "Changed", "Deprecated", "Removed", "Fixed", "Security"]) if (kg.has(k)) out.push(`### ${k}`, ...kg.get(k)!.map((e) => `- ${e}`), "");
    } else if (fmt === "conventional") {
      out.push(repo ? `## [${version}](${repo}/compare/v${prevVersion(version)}...v${version}) (${date})` : `## ${version} (${date})`, "");
      if (breaking.length) out.push(`### ${emoji ? "⚠ " : ""}BREAKING CHANGES`, "", ...breaking.map((b) => `* ${b}`), "");
      for (const t of order) out.push(`### ${title(t)}`, "", ...groups.get(t)!.map((e) => `* ${e}`), "");
    } else {
      out.push(`${version} (${date})`, "");
      if (breaking.length) out.push("BREAKING:", ...breaking.map((b) => `  - ${b.replace(/\*\*/g, "")}`), "");
      for (const t of order) out.push(`${title(t)}:`, ...groups.get(t)!.map((e) => `  - ${e.replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")}`), "");
    }
    return { output: out.join("\n").trim() + "\n", note: { kind: "info", text: `${[...groups.values()].reduce((a, g) => a + g.length, 0)} entries${others ? ` · ${others} non-conventional commits skipped` : ""} · get input with: git log --oneline v${prevVersion(version)}..HEAD` } } as const;
  }, [version, repo, fmt, emoji, hideChores]);
  return (
    <Transform id="changelog" sample={SAMPLE} run={run} inputTitle="Commits (git log --oneline)" outputTitle="CHANGELOG.md" outputLang="markdown" downloadName="CHANGELOG.md"
      options={<>
        <TextInput value={version} onChange={(e) => setVersion(e.target.value)} className="w-24 font-mono" placeholder="version" />
        <TextInput value={repo} onChange={(e) => setRepo(e.target.value)} className="w-72 font-mono text-[12px]" placeholder="https://github.com/owner/repo" />
        <Segmented value={fmt} onChange={setFmt} size="sm" options={[["conventional", "Conventional"], ["keepachangelog", "Keep a Changelog"], ["plain", "Plain"]]} />
        <Toggle checked={emoji} onChange={setEmoji} label="Emoji" />
        <Toggle checked={hideChores} onChange={setHideChores} label="Hide chores/ci/tests" />
      </>} />
  );
}

function prevVersion(v: string) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v);
  if (!m) return "previous";
  const [, a, b, c] = m.map(Number);
  return +c > 0 ? `${a}.${b}.${+c - 1}` : +b > 0 ? `${a}.${+b - 1}.0` : `${+a - 1}.0.0`;
}
