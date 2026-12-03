"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { AlertTriangle } from "lucide-react";
import { CopyButton, Pane, TextInput } from "@/components/ui/kit";

type Field = { key: string; label: string; placeholder?: string; kind?: "text" | "bool"; def?: string | boolean };
type Recipe = { id: string; group: string; title: string; fields: Field[]; build: (v: Record<string, string | boolean>) => string; danger?: string; explain: string };

const s = (v: unknown) => String(v ?? "").trim();
const q = (v: unknown) => { const t = s(v); return /[\s"'$`!&|;<>()]/.test(t) ? `"${t.replace(/(["\\$`])/g, "\\$1")}"` : t; };

const RECIPES: Recipe[] = [
  { id: "undo-commit", group: "Undo", title: "Undo the last commit (keep changes)", fields: [{ key: "n", label: "How many commits", def: "1" }, { key: "staged", label: "Keep changes staged", kind: "bool", def: true }], build: (v) => `git reset ${v.staged ? "--soft" : "--mixed"} HEAD~${s(v.n) || 1}`, explain: "Moves the branch pointer back; your file changes stay in the working tree." },
  { id: "discard", group: "Undo", title: "Discard local changes to a file", fields: [{ key: "path", label: "Path", placeholder: "src/app.ts", def: "." }], build: (v) => `git restore ${q(v.path || ".")}`, danger: "Uncommitted changes in these files are lost.", explain: "Restores files from the index (last staged/committed state)." },
  { id: "unstage", group: "Undo", title: "Unstage a file", fields: [{ key: "path", label: "Path", def: "." }], build: (v) => `git restore --staged ${q(v.path || ".")}`, explain: "Removes from the staging area without touching the working copy." },
  { id: "amend", group: "Undo", title: "Fix the last commit message", fields: [{ key: "msg", label: "New message", def: "feat: add DNS lookup" }, { key: "noedit", label: "Keep message, just add staged files", kind: "bool", def: false }], build: (v) => (v.noedit ? "git commit --amend --no-edit" : `git commit --amend -m ${q(v.msg)}`), danger: "Rewrites history; avoid on commits already pushed to shared branches.", explain: "Replaces the last commit with a new one." },
  { id: "revert", group: "Undo", title: "Revert a pushed commit safely", fields: [{ key: "sha", label: "Commit", def: "abc1234" }, { key: "merge", label: "It's a merge commit", kind: "bool", def: false }], build: (v) => `git revert ${v.merge ? "-m 1 " : ""}${s(v.sha)}`, explain: "Creates a new commit that undoes the given one; history stays intact." },
  { id: "reflog", group: "Undo", title: "Recover a lost commit / branch", fields: [{ key: "sha", label: "Commit from reflog", def: "HEAD@{2}" }, { key: "branch", label: "New branch name", def: "rescue" }], build: (v) => `git reflog\ngit switch -c ${s(v.branch)} ${s(v.sha)}`, explain: "The reflog remembers where HEAD has been for ~90 days." },
  { id: "branch-new", group: "Branches", title: "Create and switch to a branch", fields: [{ key: "name", label: "Branch", def: "feature/dns" }, { key: "from", label: "Start from", def: "origin/main" }], build: (v) => `git switch -c ${s(v.name)}${s(v.from) ? ` ${s(v.from)}` : ""}`, explain: "Equivalent to the older git checkout -b." },
  { id: "branch-del", group: "Branches", title: "Delete a branch (local and remote)", fields: [{ key: "name", label: "Branch", def: "feature/old" }, { key: "force", label: "Force (unmerged)", kind: "bool", def: false }, { key: "remote", label: "Also delete on origin", kind: "bool", def: true }], build: (v) => `git branch ${v.force ? "-D" : "-d"} ${s(v.name)}${v.remote ? `\ngit push origin --delete ${s(v.name)}` : ""}`, explain: "-d refuses if the branch isn't merged; -D forces." },
  { id: "rename", group: "Branches", title: "Rename a branch", fields: [{ key: "old", label: "Old name", def: "master" }, { key: "new", label: "New name", def: "main" }], build: (v) => `git branch -m ${s(v.old)} ${s(v.new)}\ngit push origin -u ${s(v.new)}\ngit push origin --delete ${s(v.old)}`, explain: "Renames locally, pushes the new name and removes the old one." },
  { id: "prune", group: "Branches", title: "Clean up merged & stale branches", fields: [{ key: "base", label: "Base branch", def: "main" }], build: (v) => `git fetch --prune\ngit branch --merged ${s(v.base)} | grep -vE '^\\*|\\b${s(v.base)}\\b' | xargs -r git branch -d`, explain: "Removes remote-tracking refs that are gone, then local branches already merged." },
  { id: "rebase", group: "Sync", title: "Update my branch with main", fields: [{ key: "base", label: "Base", def: "origin/main" }, { key: "rebase", label: "Rebase instead of merge", kind: "bool", def: true }, { key: "autostash", label: "Auto-stash local changes", kind: "bool", def: true }], build: (v) => `git fetch origin\ngit ${v.rebase ? "rebase" : "merge"}${v.autostash ? " --autostash" : ""} ${s(v.base)}`, danger: "Rebasing rewrites your branch; push with --force-with-lease afterwards.", explain: "Brings in upstream changes." },
  { id: "force", group: "Sync", title: "Force-push safely", fields: [{ key: "branch", label: "Branch", def: "feature/dns" }], build: (v) => `git push --force-with-lease origin ${s(v.branch)}`, explain: "Refuses to overwrite commits you haven't seen, unlike --force." },
  { id: "squash", group: "Sync", title: "Squash the last N commits", fields: [{ key: "n", label: "N", def: "3" }, { key: "msg", label: "Message", def: "feat: DNS lookup tool" }], build: (v) => `git reset --soft HEAD~${s(v.n)}\ngit commit -m ${q(v.msg)}`, danger: "Rewrites history.", explain: "A non-interactive alternative to rebase -i." },
  { id: "cherry", group: "Sync", title: "Copy a commit to this branch", fields: [{ key: "sha", label: "Commit(s)", def: "abc1234" }, { key: "nocommit", label: "Stage only, don't commit", kind: "bool", def: false }], build: (v) => `git cherry-pick ${v.nocommit ? "-n " : ""}${s(v.sha)}`, explain: "Applies the changes of existing commits." },
  { id: "upstream", group: "Sync", title: "Sync a fork with upstream", fields: [{ key: "url", label: "Upstream URL", def: "https://github.com/owner/repo.git" }, { key: "branch", label: "Branch", def: "main" }], build: (v) => `git remote add upstream ${s(v.url)}\ngit fetch upstream\ngit switch ${s(v.branch)}\ngit merge --ff-only upstream/${s(v.branch)}\ngit push origin ${s(v.branch)}`, explain: "Adds the original repo as a remote and fast-forwards." },
  { id: "stash", group: "Stash", title: "Stash work in progress", fields: [{ key: "msg", label: "Message", def: "wip: half-done refactor" }, { key: "untracked", label: "Include untracked files", kind: "bool", def: true }], build: (v) => `git stash push ${v.untracked ? "-u " : ""}-m ${q(v.msg)}`, explain: "Restore later with git stash pop (or apply to keep it)." },
  { id: "stash-pop", group: "Stash", title: "Restore a stash", fields: [{ key: "idx", label: "Stash index", def: "0" }, { key: "keep", label: "Keep it in the list", kind: "bool", def: false }], build: (v) => `git stash list\ngit stash ${v.keep ? "apply" : "pop"} stash@{${s(v.idx)}}`, explain: "pop removes it after applying; apply keeps it." },
  { id: "log", group: "Inspect", title: "Pretty log / graph", fields: [{ key: "n", label: "Last N", def: "20" }, { key: "author", label: "Author", def: "" }, { key: "since", label: "Since", def: "2 weeks ago" }, { key: "path", label: "Path", def: "" }], build: (v) => `git log --oneline --graph --decorate -n ${s(v.n) || 20}${s(v.author) ? ` --author=${q(v.author)}` : ""}${s(v.since) ? ` --since=${q(v.since)}` : ""}${s(v.path) ? ` -- ${q(v.path)}` : ""}`, explain: "Compact history with branch graph." },
  { id: "search", group: "Inspect", title: "Find the commit that added/removed text", fields: [{ key: "text", label: "Text", def: "API_KEY" }], build: (v) => `git log -S ${q(v.text)} --oneline --all`, explain: "The pickaxe search finds commits where occurrences of the string changed." },
  { id: "blame", group: "Inspect", title: "Who changed these lines?", fields: [{ key: "path", label: "File", def: "src/app.ts" }, { key: "lines", label: "Lines", def: "10,40" }], build: (v) => `git blame -w -C -L ${s(v.lines)} ${q(v.path)}`, explain: "-w ignores whitespace, -C follows moved code." },
  { id: "bisect", group: "Inspect", title: "Find the commit that broke something", fields: [{ key: "good", label: "Known good", def: "v2.3.0" }, { key: "cmd", label: "Test command (optional)", def: "npm test" }], build: (v) => `git bisect start\ngit bisect bad\ngit bisect good ${s(v.good)}${s(v.cmd) ? `\ngit bisect run ${s(v.cmd)}` : ""}\n# when done:\ngit bisect reset`, explain: "Binary-searches history." },
  { id: "diff", group: "Inspect", title: "Compare branches", fields: [{ key: "a", label: "From", def: "main" }, { key: "b", label: "To", def: "HEAD" }, { key: "stat", label: "Only file stats", kind: "bool", def: true }], build: (v) => `git diff ${v.stat ? "--stat " : ""}${s(v.a)}...${s(v.b)}`, explain: "Three dots compare against the merge base." },
  { id: "tag", group: "Release", title: "Create and push a release tag", fields: [{ key: "tag", label: "Tag", def: "v2.4.0" }, { key: "msg", label: "Message", def: "Release 2.4.0" }], build: (v) => `git tag -a ${s(v.tag)} -m ${q(v.msg)}\ngit push origin ${s(v.tag)}`, explain: "Annotated tags store author, date and message." },
  { id: "rm-cached", group: "Cleanup", title: "Stop tracking a file (keep it locally)", fields: [{ key: "path", label: "Path", def: ".env" }], build: (v) => `git rm --cached ${q(v.path)}\necho ${q(v.path)} >> .gitignore\ngit commit -m ${q(`chore: stop tracking ${s(v.path)}`)}`, danger: "The file still exists in history. Rotate any secrets it contained.", explain: "Removes from the index only." },
  { id: "clean", group: "Cleanup", title: "Delete untracked files", fields: [{ key: "dirs", label: "Include directories", kind: "bool", def: true }, { key: "ignored", label: "Also ignored files (build output)", kind: "bool", def: false }], build: (v) => `git clean -n${v.dirs ? "d" : ""}${v.ignored ? "x" : ""}   # dry run\ngit clean -f${v.dirs ? "d" : ""}${v.ignored ? "x" : ""}`, danger: "Deleted files can't be recovered from git.", explain: "Run the dry-run line first." },
  { id: "config", group: "Setup", title: "First-time setup", fields: [{ key: "name", label: "Name", def: "Ada Lovelace" }, { key: "email", label: "Email", def: "ada@example.com" }], build: (v) => `git config --global user.name ${q(v.name)}\ngit config --global user.email ${q(v.email)}\ngit config --global init.defaultBranch main\ngit config --global pull.rebase true\ngit config --global push.autoSetupRemote true`, explain: "Sensible global defaults." },
  { id: "worktree", group: "Setup", title: "Work on two branches at once", fields: [{ key: "path", label: "Folder", def: "../hotfix" }, { key: "branch", label: "Branch", def: "hotfix/login" }], build: (v) => `git worktree add ${q(v.path)} -b ${s(v.branch)}`, explain: "A second checkout sharing the same repository." },
];

export default function GitBuilder() {
  const [id, setId] = useState(RECIPES[0].id);
  const [vals, setVals] = useState<Record<string, Record<string, string | boolean>>>({});
  const [filter, setFilter] = useState("");
  const r = RECIPES.find((x) => x.id === id)!;
  const v = useMemo(() => ({ ...Object.fromEntries(r.fields.map((f) => [f.key, f.def ?? ""])), ...vals[id] }), [r, vals, id]);
  const cmd = r.build(v);
  const set = (k: string, val: string | boolean) => setVals({ ...vals, [id]: { ...v, [k]: val } });
  const groups = [...new Set(RECIPES.map((x) => x.group))];
  const shown = RECIPES.filter((x) => !filter || (x.title + x.group).toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <div className="space-y-2">
        <TextInput value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="I want to…" className="w-full" />
        <div className="max-h-[620px] space-y-3 overflow-auto rounded-xl border border-border bg-surface p-2">
          {groups.map((g) => { const items = shown.filter((x) => x.group === g); if (!items.length) return null; return <div key={g}><div className="px-2 py-1 text-[10.5px] font-semibold tracking-wider text-faint uppercase">{g}</div>{items.map((x) => <button key={x.id} onClick={() => setId(x.id)} className={clsx("block w-full rounded-lg px-2.5 py-1.5 text-left text-[13px]", x.id === id ? "bg-accent-soft font-medium text-accent" : "hover:bg-surface-2")}>{x.title}</button>)}</div>; })}
        </div>
      </div>
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
          <h3 className="text-lg font-semibold">{r.title}</h3>
          <p className="mt-0.5 text-sm text-muted">{r.explain}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {r.fields.map((f) => f.kind === "bool"
              ? <label key={f.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} />{f.label}</label>
              : <label key={f.key} className="text-[12px] text-muted">{f.label}<TextInput value={String(v[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} className="mt-1 block w-full font-mono" /></label>)}
          </div>
        </div>
        {r.danger && <div className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />{r.danger}</div>}
        <Pane title="Command" actions={<CopyButton text={cmd} />}><pre className="overflow-x-auto p-4 font-mono text-[14px] leading-relaxed"><span className="select-none text-faint">$ </span>{cmd.split("\n").map((l, i) => <span key={i}>{i > 0 && <><br /><span className="select-none text-faint">{l.startsWith("#") ? "" : "$ "}</span></>}<span className={l.startsWith("#") ? "text-faint" : ""}>{l}</span></span>)}</pre></Pane>
      </div>
    </div>
  );
}
