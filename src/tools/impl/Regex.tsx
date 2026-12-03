"use client";

import { useDeferredValue, useMemo, useState } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { explainRegex, toJsPattern } from "@/lib/regexExplain";
import { CopyButton, Pane, Segmented, Select, Status, TextArea, TextInput, Toggle } from "@/components/ui/kit";

const LIBRARY: [string, string][] = [
  ["Email", String.raw`[\w.+-]+@[\w-]+\.[\w.-]+`],
  ["URL", String.raw`https?:\/\/[^\s/$.?#].[^\s]*`],
  ["IPv4", String.raw`\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b`],
  ["Date YYYY-MM-DD", String.raw`\b(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b`],
  ["UUID", String.raw`\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b`],
  ["Hex colour", String.raw`#(?:[0-9a-fA-F]{3}){1,2}\b`],
  ["Phone (intl)", String.raw`\+?\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}`],
  ["Indian PAN", String.raw`\b[A-Z]{5}\d{4}[A-Z]\b`],
  ["Strong password", String.raw`^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).{8,}$`],
  ["Semver", String.raw`\bv?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[\w.]+)?\b`],
  ["IPv6", String.raw`(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|::(?:[0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4}`],
  ["Time HH:MM (24h)", String.raw`\b([01]\d|2[0-3]):[0-5]\d\b`],
  ["ISO 8601 datetime", String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})`],
  ["Indian mobile", String.raw`(?:\+91[\s-]?)?[6-9]\d{9}\b`],
  ["US ZIP code", String.raw`\b\d{5}(?:-\d{4})?\b`],
  ["UK postcode", String.raw`\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b`],
  ["Aadhaar", String.raw`\b[2-9]\d{3}\s?\d{4}\s?\d{4}\b`],
  ["IFSC", String.raw`\b[A-Z]{4}0[A-Z0-9]{6}\b`],
  ["GSTIN", String.raw`\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b`],
  ["Credit card (any)", String.raw`\b(?:\d[ -]*?){13,19}\b`],
  ["Slug", String.raw`^[a-z0-9]+(?:-[a-z0-9]+)*$`],
  ["Username", String.raw`^[a-zA-Z0-9_]{3,16}$`],
  ["HTML tag", String.raw`<\/?([a-zA-Z][\w-]*)\b[^>]*>`],
  ["Markdown link", String.raw`\[([^\]]+)\]\(([^)]+)\)`],
  ["JWT", String.raw`eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+`],
  ["MAC address", String.raw`\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b`],
  ["Trailing whitespace", String.raw`[ \t]+$`],
  ["Duplicate words", String.raw`\b(\w+)\s+\1\b`],
];

const SAMPLE_TEXT = `Contact ada@example.com or alan.turing+dev@lab.co.uk
Server 192.168.1.20 went down on 2026-12-02 at 09:30.
Request id 3f2b8c1e-9d4a-4c7e-8b1f-0a2d3e4f5a6b, colour #6d5cff.`;

export default function Regex({ preset }: ToolProps) {
  const [pattern, setPattern] = usePref("rx:pattern", LIBRARY[0][1]);
  const [flags, setFlags] = usePref("rx:flags", "gm");
  const [text, setText] = usePref("rx:text", SAMPLE_TEXT);
  const [flavor, setFlavor] = useState("js");
  const [replace, setReplace] = useState("");
  const [useReplace, setUseReplace] = useState(false);
  const [tab, setTab] = useState<"matches" | "explain">(preset?.focus === "explain" ? "explain" : "matches");
  const dText = useDeferredValue(text);
  const dPattern = useDeferredValue(pattern);

  const compiled = useMemo(() => {
    if (!dPattern) return { re: null as RegExp | null, error: "", notes: [] as string[] };
    const t = toJsPattern(dPattern, flavor);
    try {
      const f = Array.from(new Set((flags + t.flags + "d").split(""))).join("");
      return { re: new RegExp(t.pattern, f), error: "", notes: t.notes };
    } catch (e) {
      return { re: null, error: (e as Error).message.replace(/^Invalid regular expression: /, ""), notes: t.notes };
    }
  }, [dPattern, flags, flavor]);

  const matches = useMemo(() => {
    const re = compiled.re;
    if (!re) return [];
    const res: RegExpExecArray[] = [];
    if (!re.global && !re.sticky) {
      const m = re.exec(dText);
      if (m) res.push(m);
      return res;
    }
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    const start = performance.now();
    while ((m = re.exec(dText)) && res.length < 5000) {
      res.push(m);
      if (m[0] === "") re.lastIndex++;
      if (performance.now() - start > 500) break;
    }
    return res;
  }, [compiled.re, dText]);

  const highlighted = useMemo(() => {
    const parts: React.ReactNode[] = [];
    let last = 0;
    matches.forEach((m, i) => {
      if (m.index > last) parts.push(dText.slice(last, m.index));
      parts.push(
        <mark key={i} className={clsx("rounded-[3px] px-[1px] text-fg", i % 2 ? "bg-[oklch(0.8_0.12_200/0.45)]" : "bg-[oklch(0.82_0.14_85/0.55)]")}>
          {m[0] || "​"}
        </mark>,
      );
      last = m.index + m[0].length;
    });
    parts.push(dText.slice(last));
    return parts;
  }, [matches, dText]);

  const replaced = useMemo(() => {
    if (!useReplace || !compiled.re) return "";
    try {
      return dText.replace(compiled.re, replace);
    } catch {
      return "";
    }
  }, [useReplace, compiled.re, dText, replace]);

  const tokens = useMemo(() => (pattern ? explainRegex(toJsPattern(pattern, flavor).pattern) : []), [pattern, flavor]);

  const toggleFlag = (f: string) => setFlags(flags.includes(f) ? flags.replace(f, "") : flags + f);

  return (
    <div className="space-y-4">
      {preset?.focus === "library" && (
        <Pane title={`${LIBRARY.length} ready-made patterns`}>
          <div className="grid gap-px bg-border sm:grid-cols-2">
            {LIBRARY.map(([n, p]) => (
              <button key={n} onClick={() => { setPattern(p); setFlags(n.includes("ISO") || n === "Slug" || n === "Username" || n === "Strong password" ? "m" : "gm"); }} className={clsx("bg-surface px-3.5 py-2 text-left transition hover:bg-surface-2", pattern === p && "!bg-accent-soft")}>
                <div className="text-[13px] font-medium">{n}</div>
                <code className="block truncate font-mono text-[11.5px] text-muted">{p}</code>
              </button>
            ))}
          </div>
        </Pane>
      )}
      {preset?.focus === "library" && (
        <Pane title={`${LIBRARY.length} ready-made patterns`}>
          <div className="grid gap-px bg-border sm:grid-cols-2">
            {LIBRARY.map(([n, p]) => (
              <button key={n} onClick={() => setPattern(p)} className={clsx("bg-surface px-3.5 py-2 text-left transition hover:bg-surface-2", pattern === p && "!bg-accent-soft")}>
                <div className="text-[13px] font-medium">{n}</div>
                <code className="block truncate font-mono text-[11.5px] text-muted">{p}</code>
              </button>
            ))}
          </div>
        </Pane>
      )}
      {/* Pattern */}
      <div className="rounded-xl border border-border bg-surface p-3 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <div className={clsx("flex min-w-[260px] flex-1 items-center rounded-lg border bg-surface-2 px-3 font-mono text-[14px]", compiled.error ? "border-bad" : "border-border focus-within:border-accent")}>
            <span className="text-faint">/</span>
            <input value={pattern} onChange={(e) => setPattern(e.target.value)} spellCheck={false} className="h-10 flex-1 bg-transparent px-1 outline-none" placeholder="Enter a pattern" />
            <span className="text-faint">/{flags}</span>
          </div>
          <div className="flex gap-1">
            {[["g", "global"], ["i", "ignore case"], ["m", "multiline"], ["s", "dot matches newline"], ["u", "unicode"], ["y", "sticky"]].map(([f, title]) => (
              <button key={f} title={title} onClick={() => toggleFlag(f)} className={clsx("h-8 w-8 rounded-md border font-mono text-[13px] transition", flags.includes(f) ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface text-muted hover:text-fg")}>
                {f}
              </button>
            ))}
          </div>
          <Select value={flavor} onChange={setFlavor} options={[["js", "JavaScript"], ["python", "Python"], ["java", "Java"], ["pcre", "PCRE / PHP"]]} />
          <Select value="" onChange={(v) => v && setPattern(v)} options={[["", "Library…"], ...LIBRARY.map(([n, p]) => [p, n] as [string, string])]} />
        </div>
        {compiled.error && <Status kind="error">{compiled.error}</Status>}
        {compiled.notes.length > 0 && <p className="mt-2 text-xs text-muted">Translated for the browser engine: {compiled.notes.join(" · ")}</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Test string" actions={<span className="pr-2 text-[11px] text-faint">{matches.length} match{matches.length === 1 ? "" : "es"}</span>}>
          <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={9} />
          <div className="border-t border-border bg-surface-2/50 p-3.5 font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap">{highlighted}</div>
        </Pane>

        <Pane title={<Segmented size="sm" value={tab} onChange={setTab} options={[["matches", "Matches"], ["explain", "Explanation"]]} />} bodyClassName="max-h-[560px] overflow-auto">
          {tab === "matches" ? (
            matches.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted">{compiled.error ? "Fix the pattern to see matches." : "No matches."}</p>
            ) : (
              <ol className="divide-y divide-border">
                {matches.slice(0, 500).map((m, i) => (
                  <li key={i} className="px-3.5 py-2.5 text-[13px]">
                    <div className="flex items-baseline gap-2">
                      <span className="w-6 text-[11px] text-faint tabular-nums">{i + 1}</span>
                      <code className="rounded bg-[oklch(0.82_0.14_85/0.35)] px-1 font-mono break-all">{m[0] || "(empty)"}</code>
                      <span className="ml-auto text-[11px] text-faint tabular-nums">
                        {m.index}–{m.index + m[0].length}
                      </span>
                    </div>
                    {m.length > 1 && (
                      <div className="mt-1.5 ml-8 space-y-0.5">
                        {Array.from(m).slice(1).map((g, gi) => {
                          const name = Object.entries(m.groups ?? {}).find(([, v]) => v === g)?.[0];
                          return (
                            <div key={gi} className="flex gap-2 text-[12px]">
                              <span className="text-faint">{name ? `${name}` : `#${gi + 1}`}</span>
                              <code className="font-mono break-all">{g ?? <em className="text-faint">undefined</em>}</code>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )
          ) : (
            <ul className="p-3 font-mono text-[12.5px]">
              {tokens.map((t, i) => (
                <li key={i} className="flex gap-3 py-1" style={{ paddingLeft: t.depth * 18 }}>
                  <code
                    className={clsx(
                      "shrink-0 rounded px-1.5 py-0.5",
                      t.kind === "group" || t.kind === "end" ? "bg-accent-soft text-accent" : t.kind === "quant" ? "bg-[oklch(0.65_0.16_50/0.15)] text-[oklch(0.6_0.16_50)]" : t.kind === "class" ? "bg-[oklch(0.6_0.14_150/0.15)] text-[oklch(0.55_0.14_150)]" : t.kind === "anchor" || t.kind === "alt" ? "bg-[oklch(0.6_0.2_320/0.12)] text-[oklch(0.58_0.2_320)]" : "bg-surface-3",
                    )}
                  >
                    {t.text}
                  </code>
                  <span className="font-sans text-[13px] text-muted">{t.desc}</span>
                </li>
              ))}
            </ul>
          )}
        </Pane>
      </div>

      <div className="rounded-xl border border-border bg-surface p-3 shadow-card">
        <Toggle checked={useReplace} onChange={setUseReplace} label="Replace" />
        {useReplace && (
          <div className="mt-3 space-y-3">
            <TextInput value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Replacement: use $1, $<name> or $& for the whole match" className="w-full font-mono" />
            <Pane title="Result" actions={<CopyButton text={replaced} />}>
              <pre className="max-h-72 overflow-auto p-3.5 font-mono text-[13px] whitespace-pre-wrap">{replaced}</pre>
            </Pane>
          </div>
        )}
      </div>
    </div>
  );
}
