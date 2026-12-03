"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Search } from "lucide-react";
import type { ToolProps } from "..";
import { REFS, type RefSet } from "@/lib/refdata";
import { CopyButton } from "@/components/ui/kit";

function Table({ set, q, source }: { set: RefSet; q: string; source?: string }) {
  const s = q.trim().toLowerCase();
  const rows = set.rows.filter((r) => !s || r.some((c) => c.toLowerCase().includes(s)));
  const groups = set.groupBy !== undefined ? Array.from(new Set(rows.map((r) => r[set.groupBy!]))) : [null];
  if (!rows.length) return null;
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g ?? "all"} className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
          {(g || source) && <div className="border-b border-border bg-surface-2 px-3.5 py-2 text-[12px] font-semibold tracking-wide text-muted uppercase">{source ?? g}</div>}
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border text-left text-[11.5px] text-faint">
                  {set.cols.map((c, i) => (i === set.groupBy ? null : <th key={c} className="px-3.5 py-2 font-medium whitespace-nowrap">{c}</th>))}
                </tr>
              </thead>
              <tbody>
                {rows.filter((r) => g === null || r[set.groupBy!] === g).map((r, i) => (
                  <tr key={i} className="group border-b border-border align-top last:border-0 hover:bg-surface-2">
                    {r.map((c, j) =>
                      j === set.groupBy ? null : (
                        <td key={j} className={clsx("px-3.5 py-2", j === set.key ? "font-mono text-[12.5px] font-semibold whitespace-nowrap text-accent" : j === 0 ? "font-medium" : "text-muted", /Example|Syntax|Command/.test(set.cols[j]) && "font-mono text-[12px]")}>
                          <span className="inline-flex items-start gap-1">
                            {c}
                            {j === set.key && <span className="opacity-0 group-hover:opacity-100"><CopyButton text={c} label="" /></span>}
                          </span>
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Reference({ preset }: ToolProps) {
  const ref = (preset?.ref as string) ?? "http-headers";
  const [q, setQ] = useState("");
  const sets = useMemo(() => (ref === "errors" ? ["oracle", "postgres", "mysql", "errno", "windows"].map((k) => REFS[k]) : [REFS[ref]]), [ref]);
  const total = sets.reduce((n, s) => n + s.rows.length, 0);
  const matches = sets.reduce((n, s) => n + s.rows.filter((r) => !q.trim() || r.some((c) => c.toLowerCase().includes(q.trim().toLowerCase()))).length, 0);
  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder={ref === "errors" ? "Search any error code or message: ORA-00942, 23505, ECONNREFUSED, 0x80070005…" : `Search ${total} entries…`} className="h-11 w-full rounded-xl border border-border bg-surface pr-24 pl-10 text-[14px] shadow-card outline-none focus:border-accent" />
        <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-[12px] text-faint">{matches} / {total}</span>
      </div>
      {ref === "errors" && !q && <p className="text-sm text-muted">Covers Oracle, PostgreSQL, MySQL, Linux errno and Windows codes. For HTTP status codes, see the HTTP Status Codes tool.</p>}
      {sets.map((s) => <Table key={s.title} set={s} q={q} source={ref === "errors" ? s.title : undefined} />)}
      {matches === 0 && <p className="py-12 text-center text-sm text-muted">Nothing matches “{q}”.</p>}
      {sets.map((s) => s.note && <p key={s.title} className="text-xs text-faint">{s.note}</p>)}
    </div>
  );
}
