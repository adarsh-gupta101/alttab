"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, XCircle } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, TextArea, TextInput, Toggle } from "@/components/ui/kit";

const TYPES: [string, string, string][] = [
  ["feat", "✨", "A new feature"], ["fix", "🐛", "A bug fix"], ["docs", "📝", "Documentation only"], ["style", "💄", "Formatting, no code change"], ["refactor", "♻️", "Neither fixes a bug nor adds a feature"],
  ["perf", "⚡", "Performance improvement"], ["test", "✅", "Adding or fixing tests"], ["build", "📦", "Build system or dependencies"], ["ci", "👷", "CI configuration"], ["chore", "🔧", "Other changes"], ["revert", "⏪", "Reverts a previous commit"],
];

function Build() {
  const [type, setType] = useState("feat");
  const [scope, setScope] = useState("api");
  const [subject, setSubject] = useState("add pagination to the orders endpoint");
  const [body, setBody] = useState("");
  const [breaking, setBreaking] = useState(false);
  const [breakingNote, setBreakingNote] = useState("");
  const [issues, setIssues] = useState("");
  const [emoji, setEmoji] = useState(false);
  const msg = useMemo(() => {
    const t = TYPES.find((x) => x[0] === type)!;
    const head = `${emoji ? t[1] + " " : ""}${type}${scope ? `(${scope})` : ""}${breaking ? "!" : ""}: ${subject.trim().replace(/\.$/, "")}`;
    const parts = [head];
    if (body.trim()) parts.push(body.trim().replace(/(.{1,72})(\s+|$)/g, "$1\n").trim());
    const footer: string[] = [];
    if (breaking && breakingNote.trim()) footer.push(`BREAKING CHANGE: ${breakingNote.trim()}`);
    issues.split(/[\s,]+/).filter(Boolean).forEach((i) => footer.push(`Closes #${i.replace(/^#/, "")}`));
    if (footer.length) parts.push(footer.join("\n"));
    return parts.join("\n\n");
  }, [type, scope, subject, body, breaking, breakingNote, issues, emoji]);
  const headLen = msg.split("\n")[0].length;
  const cli = `git commit -m ${JSON.stringify(msg.split("\n\n")[0])}${msg.split("\n\n").slice(1).map((p) => ` -m ${JSON.stringify(p)}`).join("")}`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {TYPES.map(([t, e, d]) => (
            <button key={t} onClick={() => setType(t)} title={d} className={clsx("rounded-lg border px-2.5 py-1.5 text-left text-[12.5px] transition", type === t ? "border-accent bg-accent-soft" : "border-border bg-surface hover:border-border-strong")}>
              <span className="mr-1">{e}</span><b>{t}</b>
              <span className="block truncate text-[11px] text-muted">{d}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[120px_1fr] gap-2">
          <TextInput value={scope} onChange={(e) => setScope(e.target.value)} placeholder="scope" />
          <TextInput value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="short summary in imperative mood" />
        </div>
        <Pane title="Body (optional: what and why)"><TextArea value={body} onChange={(e) => setBody(e.target.value)} rows={4} className="font-sans" /></Pane>
        <div className="flex flex-wrap gap-4">
          <Toggle checked={breaking} onChange={setBreaking} label="Breaking change" />
          <Toggle checked={emoji} onChange={setEmoji} label="Gitmoji" />
        </div>
        {breaking && <TextInput value={breakingNote} onChange={(e) => setBreakingNote(e.target.value)} placeholder="Describe what breaks and how to migrate" className="w-full" />}
        <TextInput value={issues} onChange={(e) => setIssues(e.target.value)} placeholder="Closes issues: 42, 57" className="w-full" />
      </div>
      <div className="space-y-3">
        <Pane title={<span className={headLen > 72 ? "text-bad" : headLen > 50 ? "text-warn" : ""}>Commit message · header {headLen}/72</span>} actions={<CopyButton text={msg} />}>
          <pre className="p-4 font-mono text-[13px] whitespace-pre-wrap">{msg}</pre>
        </Pane>
        <Pane title="As a command" actions={<CopyButton text={cli} />}>
          <pre className="overflow-x-auto p-4 font-mono text-[12px]">{cli}</pre>
        </Pane>
      </div>
    </div>
  );
}

function lint(msg: string) {
  const lines = msg.replace(/\r/g, "").split("\n");
  const head = lines[0] ?? "";
  const m = head.match(/^(\w+)(\(([^)]*)\))?(!)?: (.+)$/);
  const checks: [boolean, string][] = [];
  checks.push([!!m, "Header follows type(scope): subject"]);
  if (m) {
    checks.push([TYPES.some((t) => t[0] === m[1]), `Type “${m[1]}” is one of ${TYPES.map((t) => t[0]).join(", ")}`]);
    checks.push([m[1] === m[1].toLowerCase(), "Type is lower-case"]);
    if (m[3] !== undefined) checks.push([m[3].length > 0 && !/\s/.test(m[3]), "Scope is not empty and has no spaces"]);
    checks.push([!/\.$/.test(m[5]), "Subject does not end with a period"]);
    checks.push([!/^[A-Z]/.test(m[5]), "Subject starts lower-case"]);
    checks.push([!/^(added|fixed|updated|changed|removed)\b/i.test(m[5]), "Subject uses the imperative mood (add, not added)"]);
  }
  checks.push([head.length <= 72, `Header is at most 72 characters (${head.length})`]);
  if (lines.length > 1) checks.push([lines[1] === "", "Blank line between header and body"]);
  checks.push([lines.slice(2).every((l) => l.length <= 100 || /^https?:\/\//.test(l)), "Body lines are at most 100 characters"]);
  if (m?.[4] || /BREAKING CHANGE/.test(msg)) checks.push([/^BREAKING[ -]CHANGE: .+/m.test(msg) || !!m?.[4], "Breaking change is described"]);
  return checks;
}

function Lint() {
  const [msg, setMsg] = usePref("commitlint:msg", "Fixed: Login bug when token expired.\nThe session wasn't refreshed");
  const checks = lint(msg);
  const ok = checks.every(([p]) => p);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Pane title="Commit message"><TextArea value={msg} onChange={(e) => setMsg(e.target.value)} rows={10} /></Pane>
      <div className="space-y-2">
        <div className={clsx("rounded-xl border px-4 py-3 font-semibold", ok ? "border-ok/30 bg-ok/8 text-ok" : "border-bad/30 bg-bad/8 text-bad")}>{ok ? "Valid Conventional Commit" : `${checks.filter(([p]) => !p).length} problem(s)`}</div>
        {checks.map(([pass, label], i) => (
          <div key={i} className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-[13px]">
            {pass ? <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" /> : <XCircle className="h-4 w-4 shrink-0 text-bad" />}
            {label}
          </div>
        ))}
        <p className="pt-2 text-xs text-faint">Example: <code className="font-mono">fix(auth): refresh the session when the token expires</code></p>
      </div>
    </div>
  );
}

export default function Commit({ preset }: ToolProps) {
  return preset?.mode === "lint" ? <Lint /> : <Build />;
}
