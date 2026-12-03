"use client";

import { useCallback, useState } from "react";
import Papa from "papaparse";
import { Segmented, Select, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

type Style = "unicode" | "rounded" | "double" | "ascii" | "markdown" | "mysql" | "rst" | "compact";
// [top-left, top-mid, top-right, mid-left, mid-mid, mid-right, bottom-left, bottom-mid, bottom-right, horizontal, vertical, header-horizontal]
const BOX: Record<Exclude<Style, "markdown" | "rst" | "compact">, string[]> = {
  unicode: ["┌", "┬", "┐", "├", "┼", "┤", "└", "┴", "┘", "─", "│", "─"],
  rounded: ["╭", "┬", "╮", "├", "┼", "┤", "╰", "┴", "╯", "─", "│", "─"],
  double: ["╔", "╦", "╗", "╠", "╬", "╣", "╚", "╩", "╝", "═", "║", "═"],
  ascii: ["+", "+", "+", "+", "+", "+", "+", "+", "+", "-", "|", "="],
  mysql: ["+", "+", "+", "+", "+", "+", "+", "+", "+", "-", "|", "-"],
};
const SAMPLE = `id,name,role,joined
1,Ada Lovelace,Engineer,2024-03-01
2,Linus,Maintainer,2025-11-20
3,Grace Hopper,Admiral,2023-07-14
4,Margaret Hamilton,Lead,2026-01-02`;
const w = (s: string) => [...s].reduce((n, c) => n + (/[ᄀ-ᅟ⺀-꓏가-힣豈-﫿＀-｠￠-￦]|\p{Extended_Pictographic}/u.test(c) ? 2 : 1), 0);

export default function AsciiTable() {
  const [style, setStyle] = useState<Style>("unicode");
  const [align, setAlign] = useState<"l" | "c" | "r" | "auto">("auto");
  const [header, setHeader] = useState(true);
  const [rowLines, setRowLines] = useState(false);
  const [pad, setPad] = useState(1);
  const run = useCallback((input: string) => {
    let rows: string[][];
    const t = input.trim();
    if (t.startsWith("[")) { const arr = JSON.parse(t) as Record<string, unknown>[] | unknown[][]; if (Array.isArray(arr[0])) rows = (arr as unknown[][]).map((r) => r.map((c) => String(c ?? ""))); else { const keys = [...new Set((arr as Record<string, unknown>[]).flatMap((o) => Object.keys(o)))]; rows = [keys, ...(arr as Record<string, unknown>[]).map((o) => keys.map((k) => (o[k] === undefined || o[k] === null ? "" : typeof o[k] === "object" ? JSON.stringify(o[k]) : String(o[k]))))]; } }
    else if (/^\|.*\|\s*$/m.test(t)) rows = t.split(/\r?\n/).filter((l) => l.trim() && !/^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/.test(l.trim())).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
    else rows = Papa.parse<string[]>(t, { delimiter: t.includes("\t") ? "\t" : "", skipEmptyLines: true }).data;
    const n = Math.max(...rows.map((r) => r.length));
    rows = rows.map((r) => Array.from({ length: n }, (_, i) => String(r[i] ?? "").replace(/\r?\n/g, " ")));
    const widths = Array.from({ length: n }, (_, i) => Math.max(1, ...rows.map((r) => w(r[i]))));
    const numeric = Array.from({ length: n }, (_, i) => rows.slice(header ? 1 : 0).every((r) => !r[i] || /^-?[\d,.]+%?$/.test(r[i])));
    const P = " ".repeat(pad);
    const cell = (s: string, i: number, isHead: boolean) => {
      const a = align === "auto" ? (numeric[i] && !isHead ? "r" : "l") : align;
      const g = widths[i] - w(s);
      return a === "r" ? " ".repeat(g) + s : a === "c" ? " ".repeat(g >> 1) + s + " ".repeat(g - (g >> 1)) : s + " ".repeat(g);
    };
    const out: string[] = [];
    if (style === "markdown") {
      out.push(`| ${rows[0].map((c, i) => cell(c, i, true)).join(" | ")} |`, `| ${widths.map((x, i) => { const a = align === "auto" ? (numeric[i] ? "r" : "l") : align; const d = "-".repeat(Math.max(3, x)); return a === "r" ? d.slice(1) + ":" : a === "c" ? ":" + d.slice(2) + ":" : d; }).join(" | ")} |`);
      rows.slice(1).forEach((r) => out.push(`| ${r.map((c, i) => cell(c, i, false)).join(" | ")} |`));
    } else if (style === "rst") {
      const bar = widths.map((x) => "=".repeat(x + pad * 2)).join(" ");
      out.push(bar);
      rows.forEach((r, ri) => { out.push(r.map((c, i) => P + cell(c, i, ri === 0) + P).join(" ").trimEnd()); if (ri === 0 && header) out.push(bar); });
      out.push(bar);
    } else if (style === "compact") {
      rows.forEach((r, ri) => { out.push(r.map((c, i) => cell(c, i, ri === 0)).join("  ").trimEnd()); if (ri === 0 && header) out.push(widths.map((x) => "-".repeat(x)).join("  ")); });
    } else {
      const b = BOX[style];
      const line = (l: string, m: string, r: string, h: string) => l + widths.map((x) => h.repeat(x + pad * 2)).join(m) + r;
      out.push(line(b[0], b[1], b[2], b[9]));
      rows.forEach((r, ri) => {
        out.push(b[10] + r.map((c, i) => P + cell(c, i, header && ri === 0) + P).join(b[10]) + b[10]);
        if (header && ri === 0) out.push(line(b[3], b[4], b[5], b[11]));
        else if (rowLines && ri < rows.length - 1) out.push(line(b[3], b[4], b[5], b[9]));
      });
      out.push(line(b[6], b[7], b[8], b[9]));
    }
    return { output: out.join("\n"), note: { kind: "info", text: `${rows.length - (header ? 1 : 0)} rows × ${n} columns` } } as const;
  }, [style, align, header, rowLines, pad]);
  return (
    <Transform id="ascii-table" sample={SAMPLE} run={run} inputTitle="CSV, TSV, JSON array or Markdown table" outputTitle="Text table" downloadName="table.txt"
      options={<>
        <Select label="Style" value={style} onChange={setStyle} options={[["unicode", "Unicode box"], ["rounded", "Rounded"], ["double", "Double line"], ["ascii", "ASCII +--+"], ["mysql", "MySQL CLI"], ["markdown", "Markdown"], ["rst", "reStructuredText"], ["compact", "Compact"]]} />
        <Segmented value={align} onChange={setAlign} size="sm" options={[["auto", "Auto"], ["l", "Left"], ["c", "Center"], ["r", "Right"]]} />
        <Toggle checked={header} onChange={setHeader} label="Header row" />
        <Toggle checked={rowLines} onChange={setRowLines} label="Row separators" />
        <Select label="Padding" value={pad} onChange={setPad} options={[[0, "0"], [1, "1"], [2, "2"]]} />
      </>} />
  );
}
