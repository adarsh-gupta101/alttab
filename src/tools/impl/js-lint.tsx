"use client";

import { useDeferredValue, useEffect, useState } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { CodeEditor, Pane, Status, Toggle, Toolbar } from "@/components/ui/kit";

const SAMPLE = `var total = 0
function addItem(item, unused) {
  if (item.price == null) {
    console.log("missing price")
  }
  total = total + item.price
  return
  total
}
const items = [{price: 2}, {price: 3}]
for (let i = 0; i < items.length; i++) { addItem(items[i]) }
if (total = 5) { debugger }
`;

const RULES: Record<string, ["error" | "warn", string]> = {
  "no-undef": ["error", "Undefined variables"],
  "no-unused-vars": ["warn", "Unused variables"],
  "no-unreachable": ["error", "Unreachable code"],
  "no-cond-assign": ["error", "Assignment in conditions"],
  "no-debugger": ["error", "debugger statements"],
  eqeqeq: ["warn", "Require === and !=="],
  "no-var": ["warn", "Prefer let/const over var"],
  "prefer-const": ["warn", "Prefer const"],
  "no-console": ["warn", "console.* calls"],
  "no-dupe-keys": ["error", "Duplicate object keys"],
  "no-empty": ["warn", "Empty blocks"],
  "no-redeclare": ["error", "Redeclared variables"],
  "no-self-compare": ["error", "Comparing a value to itself"],
  "no-unsafe-finally": ["error", "Control flow in finally"],
  "use-isnan": ["error", "Use Number.isNaN"],
  "valid-typeof": ["error", "Valid typeof strings"],
  curly: ["warn", "Require braces"],
  "no-implicit-globals": ["warn", "No implicit globals"],
  "no-shadow": ["warn", "Variable shadowing"],
  semi: ["warn", "Require semicolons"],
};

interface Msg {
  line: number;
  column: number;
  message: string;
  ruleId: string | null;
  severity: number;
}

export default function JsLint() {
  const [code, setCode] = usePref("lint:code", SAMPLE);
  const [enabled, setEnabled] = usePref("lint:rules", Object.keys(RULES).filter((r) => !["no-shadow", "semi", "curly", "no-implicit-globals"].includes(r)).join(","));
  const [browser, setBrowser] = useState(true);
  const [module, setModule] = useState(true);
  const deferred = useDeferredValue(code);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const on = new Set(enabled.split(",").filter(Boolean));

  useEffect(() => {
    let c = false;
    (async () => {
      const { Linter } = await import("eslint-linter-browserify");
      const linter = new Linter({ configType: "flat" } as never);
      const rules = Object.fromEntries([...on].map((r) => [r, RULES[r]?.[0] ?? "warn"]));
      const globals: Record<string, "readonly"> = {};
      "console setTimeout clearTimeout setInterval clearInterval Promise Map Set JSON Math Date Number String Object Array Symbol Error RegExp parseInt parseFloat isNaN fetch URL URLSearchParams structuredClone queueMicrotask"
        .split(" ")
        .forEach((g) => (globals[g] = "readonly"));
      if (browser) "window document navigator localStorage sessionStorage location history alert requestAnimationFrame HTMLElement Event CustomEvent".split(" ").forEach((g) => (globals[g] = "readonly"));
      else "process require module exports __dirname __filename Buffer global".split(" ").forEach((g) => (globals[g] = "readonly"));
      const out = linter.verify(deferred, [{ languageOptions: { ecmaVersion: "latest", sourceType: module ? "module" : "script", globals }, rules }] as never) as Msg[];
      if (!c) setMsgs(out);
    })().catch((e) => !c && setMsgs([{ line: 1, column: 1, message: String(e.message ?? e), ruleId: null, severity: 2 }]));
    return () => {
      c = true;
    };
  }, [deferred, enabled, browser, module]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (r: string) => {
    const n = new Set(on);
    if (n.has(r)) n.delete(r);
    else n.add(r);
    setEnabled([...n].join(","));
  };
  const lines = code.split("\n");

  return (
    <div>
      <Toolbar>
        <Toggle checked={browser} onChange={setBrowser} label="Browser globals (off = Node)" />
        <Toggle checked={module} onChange={setModule} label="ES module" />
      </Toolbar>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {Object.entries(RULES).map(([r, [, label]]) => (
          <button key={r} title={r} onClick={() => toggle(r)} className={clsx("rounded-full border px-2.5 py-1 text-[12px] transition", on.has(r) ? "border-accent/40 bg-accent-soft" : "border-border text-faint hover:text-fg")}>
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Pane title="JavaScript" bodyClassName="h-[480px] overflow-auto">
          <CodeEditor value={code} onChange={setCode} lang="javascript" minHeight="480px" />
        </Pane>
        <div>
          {msgs && msgs.length === 0 && <Status kind="ok">No problems found with the selected rules.</Status>}
          {msgs && msgs.length > 0 && (
            <div className="space-y-2">
              <Status kind="error">
                {msgs.filter((m) => m.severity === 2).length} errors, {msgs.filter((m) => m.severity === 1).length} warnings
              </Status>
              {msgs.map((m, i) => (
                <div key={i} className="rounded-xl border border-border bg-surface p-3 text-[13px] shadow-card">
                  <div className="flex items-baseline gap-2">
                    <span className={clsx("rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase", m.severity === 2 ? "bg-bad/15 text-bad" : "bg-warn/15 text-warn")}>{m.severity === 2 ? "error" : "warning"}</span>
                    <span className="font-mono text-[12px] text-muted">
                      {m.line}:{m.column}
                    </span>
                    {m.ruleId && <span className="ml-auto font-mono text-[11px] text-faint">{m.ruleId}</span>}
                  </div>
                  <p className="mt-1">{m.message}</p>
                  <pre className="mt-1.5 overflow-x-auto rounded bg-surface-2 px-2 py-1 font-mono text-[12px]">{lines[m.line - 1]}</pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
