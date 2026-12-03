"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import semver from "semver";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Status, TextArea, TextInput, Toggle } from "@/components/ui/kit";

function Check() {
  const [a, setA] = usePref("semver:a", "1.4.2");
  const [b, setB] = usePref("semver:b", "1.10.0-beta.1");
  const [range, setRange] = usePref("semver:range", "^1.4.0");
  const [list, setList] = usePref("semver:list", "1.3.9\n1.4.0\n1.4.2\n1.9.9\n1.10.0-beta.1\n2.0.0\n0.9.0");
  const [pre, setPre] = useState(false);

  const va = semver.valid(a);
  const vb = semver.valid(b);
  const cmp = va && vb ? semver.compare(va, vb) : null;
  const validRange = semver.validRange(range);
  const versions = list.split(/[\s,]+/).filter(Boolean);
  const results = versions.map((v) => ({ v, valid: !!semver.valid(v), ok: !!semver.valid(v) && !!validRange && semver.satisfies(v, range, { includePrerelease: pre }) }));
  const max = validRange ? semver.maxSatisfying(versions.filter((v) => semver.valid(v)), range, { includePrerelease: pre }) : null;

  const explain = useMemo(() => {
    if (!validRange) return "";
    return validRange
      .split("||")
      .map((set) =>
        set
          .trim()
          .split(" ")
          .map((c) => c.replace(/^>=/, "≥ ").replace(/^<=/, "≤ ").replace(/^>/, "> ").replace(/^</, "< "))
          .join(" and "),
      )
      .join("  OR  ");
  }, [validRange]);

  return (
    <div className="space-y-4">
      <Pane title="Compare two versions">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <TextInput value={a} onChange={(e) => setA(e.target.value)} className="w-44 font-mono" />
          <span className="grid h-10 w-10 place-items-center rounded-full bg-accent-soft font-mono text-lg font-bold text-accent">{cmp === null ? "?" : cmp < 0 ? "<" : cmp > 0 ? ">" : "="}</span>
          <TextInput value={b} onChange={(e) => setB(e.target.value)} className="w-44 font-mono" />
          <span className="text-sm text-muted">
            {cmp === null ? "Enter two valid versions (MAJOR.MINOR.PATCH)." : cmp === 0 ? "Equal" : `${cmp < 0 ? a : b} is older · difference: ${semver.diff(va!, vb!) ?? "none"}`}
          </span>
        </div>
      </Pane>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Range">
          <div className="space-y-3 p-4">
            <TextInput value={range} onChange={(e) => setRange(e.target.value)} className="w-full font-mono" placeholder="^1.2.0, ~2.3, >=1.0.0 <2.0.0, 1.x || 2.x" />
            {validRange ? (
              <p className="text-sm">
                Means: <code className="font-mono text-accent">{explain || "any version"}</code>
              </p>
            ) : (
              <Status kind="error">Not a valid range.</Status>
            )}
            <Toggle checked={pre} onChange={setPre} label="Include pre-releases" />
            {max && (
              <p className="text-sm text-muted">
                Highest matching version: <span className="font-mono font-semibold text-fg">{max}</span>
              </p>
            )}
          </div>
        </Pane>
        <Pane title="Versions to test">
          <div className="grid grid-cols-2">
            <TextArea value={list} onChange={(e) => setList(e.target.value)} rows={9} className="border-r border-border" />
            <ul className="p-2 font-mono text-[13px]">
              {results.map((r, i) => (
                <li key={i} className={clsx("flex justify-between rounded px-2 py-0.5", r.ok ? "text-ok" : r.valid ? "text-faint" : "text-bad")}>
                  <span>{r.v}</span>
                  <span>{!r.valid ? "invalid" : r.ok ? "✓ matches" : "no"}</span>
                </li>
              ))}
            </ul>
          </div>
        </Pane>
      </div>
      <Pane title="Sorted">
        <p className="p-3 font-mono text-[13px]">{semver.sort(versions.filter((v) => semver.valid(v))).join("  <  ")}</p>
      </Pane>
    </div>
  );
}

const TYPES = [
  ["major", "Breaking change", "Removed or changed public API"],
  ["minor", "New feature", "Backwards-compatible additions"],
  ["patch", "Bug fix", "Backwards-compatible fixes"],
  ["premajor", "Pre-release major", ""],
  ["preminor", "Pre-release minor", ""],
  ["prepatch", "Pre-release patch", ""],
  ["prerelease", "Next pre-release", ""],
] as const;

function Bump() {
  const [v, setV] = usePref("semver:bump", "2.3.1");
  const [preid, setPreid] = usePref("semver:preid", "beta");
  const [commits, setCommits] = usePref("semver:commits", "feat(api): add pagination to /orders\nfix: handle empty cart\nchore: bump deps\nfeat!: drop Node 16 support");
  const valid = semver.valid(v);
  const suggested = useMemo(() => {
    const lines = commits.split("\n");
    if (lines.some((l) => /^\w+(\(.+\))?!:/.test(l) || /BREAKING CHANGE/.test(l))) return "major";
    if (lines.some((l) => /^feat(\(.+\))?:/.test(l))) return "minor";
    if (lines.some((l) => /^(fix|perf)(\(.+\))?:/.test(l))) return "patch";
    return null;
  }, [commits]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Pane title="Current version">
          <div className="flex gap-3 p-4">
            <TextInput value={v} onChange={(e) => setV(e.target.value)} className="flex-1 font-mono text-base" />
            <TextInput value={preid} onChange={(e) => setPreid(e.target.value)} className="w-28 font-mono" placeholder="pre-id" />
          </div>
          {!valid && <div className="px-4 pb-4"><Status kind="error">Not a valid semantic version.</Status></div>}
        </Pane>
        <Pane title="Commits since last release (Conventional Commits)">
          <TextArea value={commits} onChange={(e) => setCommits(e.target.value)} rows={8} />
        </Pane>
        {suggested && valid && (
          <Status kind="ok">
            Suggested bump: <b>{suggested}</b> → <span className="font-mono">{semver.inc(valid, suggested as semver.ReleaseType)}</span>
          </Status>
        )}
      </div>
      <Pane title="Next versions">
        <table className="w-full text-[13px]">
          <tbody>
            {TYPES.map(([t, label, desc]) => {
              const next = valid ? (preid ? semver.inc(valid, t, preid) : semver.inc(valid, t)) : null;
              return (
                <tr key={t} className={clsx("border-b border-border last:border-0", suggested === t && "bg-accent-soft")}>
                  <td className="px-3.5 py-2.5">
                    <div className="font-medium">{label}</div>
                    {desc && <div className="text-[12px] text-muted">{desc}</div>}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[12px] text-faint">{t}</td>
                  <td className="px-3.5 py-2.5 font-mono font-semibold">{next ?? "-"}</td>
                  <td className="w-10">{next && <CopyButton text={next} label="" />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Pane>
    </div>
  );
}

export default function Semver({ preset }: ToolProps) {
  return preset?.mode === "bump" ? <Bump /> : <Check />;
}
