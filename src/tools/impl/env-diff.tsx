"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, DownloadButton, Pane, Select, TextArea, Toggle } from "@/components/ui/kit";

function parseEnv(s: string) {
  const out = new Map<string, string>();
  for (const raw of s.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.replace(/^export\s+/, "").match(/^([\w.-]+)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2];
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    out.set(m[1], v);
  }
  return out;
}
const mask = (v: string) => (v.length <= 4 ? "••••" : v.slice(0, 2) + "•".repeat(Math.min(12, v.length - 4)) + v.slice(-2));
const SECRET = /pass|secret|token|key|private|credential|auth/i;

const ENVS: [string, string][] = [
  ["development", `APP_ENV=development\nDATABASE_URL=postgres://localhost/app\nREDIS_URL=redis://localhost:6379\nSTRIPE_KEY=sk_test_123\nLOG_LEVEL=debug\nFEATURE_SEARCH=true\nSENTRY_DSN=`],
  ["staging", `APP_ENV=staging\nDATABASE_URL=postgres://staging-db/app\nREDIS_URL=redis://staging-cache:6379\nSTRIPE_KEY=sk_test_456\nLOG_LEVEL=info\nSENTRY_DSN=https://abc@sentry.io/1`],
  ["production", `APP_ENV=production\nDATABASE_URL=postgres://prod-db/app\nSTRIPE_KEY=sk_live_789\nLOG_LEVEL=warn\nFEATURE_SEARCH=true\nSENTRY_DSN=https://abc@sentry.io/1\nCDN_URL=https://cdn.example.com`],
];

export default function EnvDiff({ preset }: ToolProps) {
  const merge = preset?.mode === "merge";
  const [files, setFiles] = usePref("envdiff:files", JSON.stringify(ENVS));
  const list: [string, string][] = (() => {
    try {
      return JSON.parse(files);
    } catch {
      return ENVS;
    }
  })();
  const setList = (l: [string, string][]) => setFiles(JSON.stringify(l));
  const [reveal, setReveal] = useState(false);
  const [onlyDiff, setOnlyDiff] = useState(true);
  const [strategy, setStrategy] = useState<"last" | "first">("last");
  const [base, setBase] = useState(0);

  const maps = list.map(([, t]) => parseEnv(t));
  const keys = Array.from(new Set(maps.flatMap((m) => [...m.keys()]))).sort();
  const rows = keys.map((k) => {
    const vals = maps.map((m) => m.get(k));
    const missing = vals.some((v) => v === undefined);
    const empty = vals.some((v) => v === "");
    const differs = new Set(vals.filter((v) => v !== undefined)).size > 1;
    return { k, vals, missing, empty, differs };
  });
  const shown = onlyDiff ? rows.filter((r) => r.missing || r.differs || r.empty) : rows;

  const merged = useMemo(() => {
    const order = strategy === "last" ? maps : [...maps].reverse();
    const out = new Map<string, string>();
    order.forEach((m) => m.forEach((v, k) => out.set(k, v)));
    return [...out.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${/\s|#/.test(v) ? JSON.stringify(v) : v}`).join("\n") + "\n";
  }, [maps, strategy]);

  const example = keys.map((k) => `${k}=${SECRET.test(k) ? "" : (maps[base]?.get(k) ?? "")}`).join("\n") + "\n";

  return (
    <div className="space-y-4">
      <div className={clsx("grid gap-3", list.length === 2 ? "lg:grid-cols-2" : list.length >= 3 ? "lg:grid-cols-3" : "")}>
        {list.map(([name, text], i) => (
          <Pane key={i} title={<input value={name} onChange={(e) => setList(list.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} className="bg-transparent font-semibold tracking-wide uppercase outline-none" />} actions={list.length > 2 && <Button size="sm" variant="ghost" onClick={() => setList(list.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>}>
            <TextArea value={text} onChange={(e) => setList(list.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} rows={8} className="whitespace-pre" wrap="off" />
          </Pane>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {list.length < 5 && <Button size="sm" onClick={() => setList([...list, [`env${list.length + 1}`, ""]])}><Plus className="h-3.5 w-3.5" /> Add environment</Button>}
        <Toggle checked={onlyDiff} onChange={setOnlyDiff} label="Only problems & differences" />
        <Button size="sm" variant="ghost" onClick={() => setReveal(!reveal)}>{reveal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {reveal ? "Hide" : "Show"} values</Button>
        <span className="ml-auto text-sm text-muted">{keys.length} keys · <span className="text-bad">{rows.filter((r) => r.missing).length} missing somewhere</span> · <span className="text-warn">{rows.filter((r) => r.differs).length} differ</span></span>
      </div>
      <Pane title="Comparison" bodyClassName="max-h-[480px] overflow-auto">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-surface-2"><tr><th className="px-3 py-1.5 text-left font-medium">Key</th>{list.map(([n]) => <th key={n} className="px-3 py-1.5 text-left font-medium">{n}</th>)}</tr></thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.k} className="border-t border-border">
                <td className="px-3 py-1.5 font-mono font-medium">{r.k}</td>
                {r.vals.map((v, i) => (
                  <td key={i} className={clsx("px-3 py-1.5 font-mono", v === undefined ? "bg-bad/10 text-bad" : v === "" ? "bg-warn/10 text-warn" : r.differs ? "text-fg" : "text-muted")}>
                    {v === undefined ? "missing" : v === "" ? "(empty)" : reveal || !SECRET.test(r.k) ? v : mask(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Pane>
      <div className="grid gap-4 lg:grid-cols-2">
        {merge && (
          <Pane title="Merged .env" actions={<><Select value={strategy} onChange={setStrategy} options={[["last", "Later files win"], ["first", "Earlier files win"]]} /><CopyButton text={merged} /><DownloadButton data={merged} filename=".env" /></>}>
            <pre className="max-h-72 overflow-auto p-3.5 font-mono text-[12px]">{reveal ? merged : merged.replace(/^([^=]*(?:PASS|SECRET|TOKEN|KEY|PRIVATE|AUTH)[^=]*=)(.+)$/gim, (_, k, v) => k + mask(v))}</pre>
          </Pane>
        )}
        <Pane title=".env.example (secrets blanked)" actions={<><Select value={base} onChange={setBase} options={list.map(([n], i) => [i, `Values from ${n}`] as [number, string])} /><CopyButton text={example} /><DownloadButton data={example} filename=".env.example" /></>}>
          <pre className="max-h-72 overflow-auto p-3.5 font-mono text-[12px]">{example}</pre>
        </Pane>
        {!merge && (
          <div className="rounded-xl border border-border bg-surface p-4 text-[13px] text-muted">
            Everything stays in your browser. Values of keys that look like secrets are masked until you click Show values.
          </div>
        )}
      </div>
    </div>
  );
}
