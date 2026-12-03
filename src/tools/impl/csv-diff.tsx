"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { FileDrop, Pane, Select, Status, TextArea, Toggle } from "@/components/ui/kit";

const A = `id,name,email,plan,seats\n1,Ada Lovelace,ada@example.com,pro,5\n2,Alan Turing,alan@example.com,free,1\n3,Grace Hopper,grace@example.com,pro,10\n4,Linus Torvalds,linus@example.com,team,3`;
const B = `id,name,email,plan,seats\n1,Ada Lovelace,ada@example.com,pro,8\n2,Alan Turing,alan@example.org,free,1\n4,Linus Torvalds,linus@example.com,enterprise,3\n5,Margaret Hamilton,margaret@example.com,pro,2`;

type Row = Record<string, string>;

export default function CsvDiff() {
  const [a, setA] = usePref("csvdiff:a", A);
  const [b, setB] = usePref("csvdiff:b", B);
  const [key, setKey] = useState("");
  const [trim, setTrim] = useState(true);
  const [ci, setCi] = useState(false);
  const [onlyChanged, setOnlyChanged] = useState(true);
  const da = useDeferredValue(a);
  const db = useDeferredValue(b);
  const [parsed, setParsed] = useState<{ ra: Row[]; rb: Row[]; cols: string[] } | null>(null);

  useEffect(() => {
    (async () => {
      const Papa = (await import("papaparse")).default;
      const pa = Papa.parse<Row>(da.trim(), { header: true, skipEmptyLines: true });
      const pb = Papa.parse<Row>(db.trim(), { header: true, skipEmptyLines: true });
      setParsed({ ra: pa.data, rb: pb.data, cols: Array.from(new Set([...(pa.meta.fields ?? []), ...(pb.meta.fields ?? [])])) });
    })();
  }, [da, db]);

  const keyCol = key || parsed?.cols[0] || "";
  const res = useMemo(() => {
    if (!parsed) return null;
    const norm = (v: string | undefined) => {
      let s = v ?? "";
      if (trim) s = s.trim();
      if (ci) s = s.toLowerCase();
      return s;
    };
    const ma = new Map(parsed.ra.map((r) => [norm(r[keyCol]), r]));
    const mb = new Map(parsed.rb.map((r) => [norm(r[keyCol]), r]));
    const rows: { k: string; status: "added" | "removed" | "changed" | "same"; a?: Row; b?: Row; changed: Set<string> }[] = [];
    for (const [k, ra] of ma) {
      const rb = mb.get(k);
      if (!rb) rows.push({ k, status: "removed", a: ra, changed: new Set() });
      else {
        const changed = new Set(parsed.cols.filter((c) => norm(ra[c]) !== norm(rb[c])));
        rows.push({ k, status: changed.size ? "changed" : "same", a: ra, b: rb, changed });
      }
    }
    for (const [k, rb] of mb) if (!ma.has(k)) rows.push({ k, status: "added", b: rb, changed: new Set() });
    const dupes = parsed.ra.length - ma.size + parsed.rb.length - mb.size;
    return { rows, dupes, colsAdded: parsed.cols.filter((c) => !(c in (parsed.ra[0] ?? {}))), colsRemoved: parsed.cols.filter((c) => !(c in (parsed.rb[0] ?? {}))) };
  }, [parsed, keyCol, trim, ci]);

  const count = (s: string) => res?.rows.filter((r) => r.status === s).length ?? 0;
  const shown = res?.rows.filter((r) => !onlyChanged || r.status !== "same") ?? [];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {[["Old CSV", a, setA], ["New CSV", b, setB]].map(([t, v, set]) => (
          <div key={t as string} className="space-y-2">
            <Pane title={t as string}><TextArea value={v as string} onChange={(e) => (set as (s: string) => void)(e.target.value)} rows={8} className="whitespace-pre" wrap="off" /></Pane>
            <FileDrop onFiles={async (f) => (set as (s: string) => void)(await f[0].text())} accept=".csv,.tsv,.txt" className="!p-3"><p className="text-[12.5px]">Drop a CSV file</p></FileDrop>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {parsed && <Select label="Match rows by" value={keyCol} onChange={setKey} options={parsed.cols.map((c) => [c, c] as [string, string])} />}
        <Toggle checked={trim} onChange={setTrim} label="Ignore surrounding spaces" />
        <Toggle checked={ci} onChange={setCi} label="Ignore case" />
        <Toggle checked={onlyChanged} onChange={setOnlyChanged} label="Hide unchanged rows" />
        <span className="ml-auto text-sm">
          <span className="text-ok">+{count("added")}</span> · <span className="text-bad">−{count("removed")}</span> · <span className="text-warn">~{count("changed")}</span> · <span className="text-muted">{count("same")} same</span>
        </span>
      </div>
      {res && res.dupes > 0 && <Status kind="info">{res.dupes} row(s) share a key with another row; only the last one is compared. Pick a unique column.</Status>}
      {res && (res.colsAdded.length > 0 || res.colsRemoved.length > 0) && <Status kind="info">Columns added: {res.colsAdded.join(", ") || "none"} · removed: {res.colsRemoved.join(", ") || "none"}</Status>}
      {parsed && (
        <Pane title="Row-by-row comparison" bodyClassName="max-h-[560px] overflow-auto">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2">
              <tr>
                <th className="px-2 py-1.5 text-left font-medium text-muted" />
                {parsed.cols.map((c) => <th key={c} className="px-2.5 py-1.5 text-left font-medium">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.status + r.k} className={clsx("border-t border-border align-top", r.status === "added" && "bg-ok/8", r.status === "removed" && "bg-bad/8")}>
                  <td className={clsx("px-2 py-1.5 font-mono font-bold", r.status === "added" ? "text-ok" : r.status === "removed" ? "text-bad" : r.status === "changed" ? "text-warn" : "text-faint")}>{{ added: "+", removed: "−", changed: "~", same: "" }[r.status]}</td>
                  {parsed.cols.map((c) => (
                    <td key={c} className={clsx("px-2.5 py-1.5", r.changed.has(c) && "bg-warn/15")}>
                      {r.changed.has(c) ? (
                        <>
                          <span className="text-bad line-through">{r.a?.[c]}</span> <span className="text-ok">{r.b?.[c]}</span>
                        </>
                      ) : (
                        (r.b ?? r.a)?.[c]
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Pane>
      )}
    </div>
  );
}
