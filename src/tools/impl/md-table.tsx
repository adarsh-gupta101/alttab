"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import Papa from "papaparse";
import { Button, CopyButton, Pane, Segmented, TextArea, Toggle } from "@/components/ui/kit";

type Align = "l" | "c" | "r" | "";
const width = (s: string) => [...s].reduce((w, c) => w + (/[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|\p{Extended_Pictographic}/u.test(c) ? 2 : 1), 0);
const pad = (s: string, n: number, a: Align) => { const g = n - width(s); return a === "r" ? " ".repeat(g) + s : a === "c" ? " ".repeat(Math.floor(g / 2)) + s + " ".repeat(Math.ceil(g / 2)) : s + " ".repeat(g); };

/** Parse an existing Markdown table back into a grid. */
function fromMarkdown(md: string) {
  const lines = md.trim().split(/\r?\n/).filter((l) => l.includes("|"));
  const split = (l: string) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());
  const sep = lines.findIndex((l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l));
  if (sep < 1) return null;
  const aligns = split(lines[sep]).map((c) => (c.startsWith(":") && c.endsWith(":") ? "c" : c.endsWith(":") ? "r" : c.startsWith(":") ? "l" : "") as Align);
  return { head: split(lines[0]), rows: lines.slice(sep + 1).map(split), aligns };
}

export default function MdTable() {
  const [head, setHead] = useState(["Tool", "Category", "Runs in browser"]);
  const [rows, setRows] = useState([["JSON Formatter", "Data", "✅"], ["cURL Converter", "API", "✅"], ["DNS Lookup", "Network", "via edge"]]);
  const [aligns, setAligns] = useState<Align[]>(["", "", "c"]);
  const [pretty, setPretty] = useState(true);
  const [paste, setPaste] = useState("");
  const cols = head.length;
  const md = useMemo(() => {
    const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, "<br>");
    const all = [head, ...rows].map((r) => Array.from({ length: cols }, (_, i) => esc(r[i] ?? "")));
    const w = Array.from({ length: cols }, (_, i) => Math.max(3, ...all.map((r) => (pretty ? width(r[i]) : 0))));
    const line = (r: string[]) => `| ${r.map((c, i) => (pretty ? pad(c, w[i], aligns[i] ?? "") : c)).join(" | ")} |`;
    const sep = `| ${w.map((n, i) => { const a = aligns[i] ?? ""; const d = "-".repeat(pretty ? Math.max(1, n - (a === "c" ? 2 : a ? 1 : 0)) : 3); return a === "c" ? `:${d}:` : a === "r" ? `${d}:` : a === "l" ? `:${d}` : d; }).join(" | ")} |`;
    return [line(all[0]), sep, ...all.slice(1).map(line)].join("\n");
  }, [head, rows, aligns, pretty, cols]);
  const setCell = (r: number, c: number, v: string) => { if (r < 0) setHead(head.map((x, i) => (i === c ? v : x))); else setRows(rows.map((row, i) => (i === r ? Array.from({ length: cols }, (_, j) => (j === c ? v : row[j] ?? "")) : row))); };
  const importText = (t: string) => {
    const m = fromMarkdown(t);
    if (m) { setHead(m.head); setRows(m.rows); setAligns(m.aligns); return; }
    const p = Papa.parse<string[]>(t.trim(), { delimiter: t.includes("\t") ? "\t" : "" });
    if (p.data.length) { setHead(p.data[0]); setRows(p.data.slice(1)); setAligns(p.data[0].map(() => "")); }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setRows([...rows, Array(cols).fill("")])}><Plus className="h-3.5 w-3.5" /> Row</Button>
        <Button size="sm" onClick={() => { setHead([...head, `Column ${cols + 1}`]); setAligns([...aligns, ""]); }}><Plus className="h-3.5 w-3.5" /> Column</Button>
        <Toggle checked={pretty} onChange={setPretty} label="Align columns" />
        <span className="text-[12px] text-faint">Paste CSV, TSV (from Excel / Sheets) or an existing Markdown table below to import.</span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-card">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="bg-surface-2">
              {head.map((h, c) => (
                <th key={c} className="border-b border-border p-1 align-top">
                  <input value={h} onChange={(e) => setCell(-1, c, e.target.value)} className="w-full rounded bg-transparent px-2 py-1 font-semibold outline-none focus:bg-surface" />
                  <div className="flex items-center justify-between px-1">
                    <Segmented value={(aligns[c] || "n") as "l" | "c" | "r" | "n"} onChange={(a) => setAligns(head.map((_, i) => (i === c ? (a === "n" ? "" : a) : aligns[i] ?? "")))} size="sm" options={[["n", "–"], ["l", "⇤"], ["c", "↔"], ["r", "⇥"]]} />
                    {cols > 1 && <button onClick={() => { setHead(head.filter((_, i) => i !== c)); setRows(rows.map((r) => r.filter((_, i) => i !== c))); setAligns(aligns.filter((_, i) => i !== c)); }} className="text-faint hover:text-bad"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>
                </th>
              ))}
              <th className="w-8 border-b border-border" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri} className="border-b border-border last:border-0">
                {head.map((_, c) => <td key={c} className="p-0.5"><input value={r[c] ?? ""} onChange={(e) => setCell(ri, c, e.target.value)} className="w-full rounded bg-transparent px-2 py-1 outline-none focus:bg-surface-2" /></td>)}
                <td><button onClick={() => setRows(rows.filter((_, i) => i !== ri))} className="px-2 text-faint hover:text-bad"><Trash2 className="h-3.5 w-3.5" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Import (CSV / TSV / Markdown)" actions={<Button size="sm" onClick={() => importText(paste)} disabled={!paste.trim()}>Import</Button>}><TextArea value={paste} onChange={(e) => setPaste(e.target.value)} rows={8} placeholder={"name,age\nAda,36\nLinus,28"} /></Pane>
        <Pane title="Markdown" actions={<CopyButton text={md} />}><pre className="overflow-x-auto p-3.5 font-mono text-[12.5px]">{md}</pre></Pane>
      </div>
    </div>
  );
}
