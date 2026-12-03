"use client";

import { useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowDown, ArrowUp } from "lucide-react";

const ROW = 30;

/** Virtualised, sortable table for large result sets. */
export function DataTable({ columns, rows, height = 520 }: { columns: string[]; rows: unknown[][]; height?: number }) {
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);
  const [scroll, setScroll] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const coll = new Intl.Collator(undefined, { numeric: true });
    return [...rows].sort((a, b) => {
      const x = a[sort.col], y = b[sort.col];
      if (typeof x === "number" && typeof y === "number") return (x - y) * sort.dir;
      return coll.compare(String(x ?? ""), String(y ?? "")) * sort.dir;
    });
  }, [rows, sort]);
  const first = Math.max(0, Math.floor(scroll / ROW) - 5);
  const visible = sorted.slice(first, first + Math.ceil(height / ROW) + 10);
  const fmt = (v: unknown) => (v === null || v === undefined ? <span className="text-faint italic">null</span> : typeof v === "object" ? JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x)) : typeof v === "bigint" ? v.toString() : String(v));
  return (
    <div ref={box} onScroll={(e) => setScroll((e.target as HTMLDivElement).scrollTop)} className="overflow-auto rounded-xl border border-border bg-surface" style={{ height }}>
      <table className="w-full border-collapse text-[12.5px]">
        <thead className="sticky top-0 z-10 bg-surface-2">
          <tr>
            <th className="w-12 border-b border-border px-2 py-1.5 text-right font-normal text-faint">#</th>
            {columns.map((c, i) => (
              <th key={i} onClick={() => setSort(sort?.col === i ? (sort.dir === 1 ? { col: i, dir: -1 } : null) : { col: i, dir: 1 })} className="cursor-pointer border-b border-border px-2.5 py-1.5 text-left font-semibold whitespace-nowrap hover:bg-surface-3">
                <span className="inline-flex items-center gap-1">{c}{sort?.col === i && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr style={{ height: first * ROW }} />
          {visible.map((r, i) => (
            <tr key={first + i} className={clsx("border-b border-border hover:bg-surface-2")} style={{ height: ROW }}>
              <td className="px-2 text-right text-[11px] text-faint tabular-nums">{first + i + 1}</td>
              {columns.map((_, j) => <td key={j} className="max-w-[360px] truncate px-2.5 font-mono text-[12px]" title={String(fmt(r[j]))}>{fmt(r[j])}</td>)}
            </tr>
          ))}
          <tr style={{ height: Math.max(0, (sorted.length - first - visible.length) * ROW) }} />
        </tbody>
      </table>
    </div>
  );
}
