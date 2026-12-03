"use client";

import { useDeferredValue, useEffect, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, MinusCircle } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Pane, Segmented, TextArea, Toggle } from "@/components/ui/kit";

const PATTERNS = `# .gitignore style: last matching rule wins, ! negates
node_modules/
*.log
dist/**
!dist/keep.txt
src/**/*.test.ts
/config.local.json
**/.DS_Store`;
const PATHS = `node_modules/react/index.js
src/app.ts
src/utils/math.test.ts
src/utils/math.ts
dist/bundle.js
dist/keep.txt
logs/error.log
config.local.json
packages/web/config.local.json
assets/.DS_Store
README.md`;

type Matcher = (p: string) => boolean;

export default function Glob() {
  const [patterns, setPatterns] = usePref("glob:patterns", PATTERNS);
  const [paths, setPaths] = usePref("glob:paths", PATHS);
  const [mode, setMode] = useState<"gitignore" | "glob">("gitignore");
  const [dot, setDot] = useState(true);
  const [nocase, setNocase] = useState(false);
  const dp = useDeferredValue(patterns);
  const dpaths = useDeferredValue(paths);
  const [results, setResults] = useState<{ path: string; matched: boolean; rule?: string; line?: number }[]>([]);

  useEffect(() => {
    (async () => {
      const picomatch = (await import("picomatch")).default;
      const rules = dp
        .split("\n")
        .map((raw, i) => ({ raw: raw.trim(), line: i + 1 }))
        .filter((r) => r.raw && !r.raw.startsWith("#"))
        .map((r) => {
          const neg = r.raw.startsWith("!");
          let p = neg ? r.raw.slice(1) : r.raw;
          let m: Matcher;
          if (mode === "gitignore") {
            const dirOnly = p.endsWith("/");
            if (dirOnly) p = p.slice(0, -1);
            const anchored = p.startsWith("/") || p.slice(0, -1).includes("/");
            p = p.replace(/^\//, "");
            const base = anchored ? p : `**/${p}`;
            const opts = { dot, nocase };
            const self = picomatch(base, opts);
            const inside = picomatch(`${base}/**`, opts);
            m = (path) => (dirOnly ? inside(path) : self(path) || inside(path));
          } else m = picomatch(p, { dot, nocase });
          return { neg, m, raw: r.raw, line: r.line };
        });
      setResults(
        dpaths
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((path) => {
            let matched = false;
            let rule: { raw: string; line: number } | undefined;
            for (const r of rules) {
              if (r.m(path)) {
                if (mode === "gitignore") {
                  matched = !r.neg;
                  rule = r;
                } else if (!r.neg) {
                  matched = true;
                  rule ??= r;
                } else {
                  matched = false;
                  rule = r;
                }
              }
            }
            return { path, matched, rule: rule?.raw, line: rule?.line };
          }),
      );
    })();
  }, [dp, dpaths, mode, dot, nocase]);

  const n = results.filter((r) => r.matched).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={mode} onChange={setMode} options={[["gitignore", ".gitignore rules"], ["glob", "Plain glob patterns"]]} />
        <Toggle checked={dot} onChange={setDot} label="Match dotfiles" />
        <Toggle checked={nocase} onChange={setNocase} label="Case-insensitive" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Pane title="Patterns (one per line)"><TextArea value={patterns} onChange={(e) => setPatterns(e.target.value)} rows={14} /></Pane>
        <Pane title="Paths to test"><TextArea value={paths} onChange={(e) => setPaths(e.target.value)} rows={14} /></Pane>
        <Pane title={`${n} ${mode === "gitignore" ? "ignored" : "matched"} · ${results.length - n} not`} bodyClassName="max-h-[420px] overflow-auto">
          <ul className="divide-y divide-border">
            {results.map((r) => (
              <li key={r.path} className="flex items-start gap-2 px-3 py-1.5 text-[12.5px]">
                {r.matched ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" /> : <MinusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />}
                <div className="min-w-0">
                  <div className={clsx("font-mono break-all", !r.matched && "text-muted")}>{r.path}</div>
                  {r.rule && <div className="text-[11px] text-faint">line {r.line}: <code className="font-mono">{r.rule}</code></div>}
                </div>
              </li>
            ))}
          </ul>
        </Pane>
      </div>
      <Pane title="Cheat sheet">
        <div className="grid gap-x-8 gap-y-1 p-4 text-[13px] sm:grid-cols-2">
          {[["*", "anything except /"], ["**", "any number of directories"], ["?", "one character"], ["[abc]", "one of a, b or c"], ["{js,ts}", "either js or ts"], ["!pattern", "negate (re-include)"], ["dir/", "directories only (.gitignore)"], ["/file", "only at the root (.gitignore)"]].map(([k, v]) => (
            <div key={k} className="flex gap-3"><code className="w-20 shrink-0 font-mono text-accent">{k}</code><span className="text-muted">{v}</span></div>
          ))}
        </div>
      </Pane>
    </div>
  );
}
