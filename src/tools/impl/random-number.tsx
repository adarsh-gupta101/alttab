"use client";

import { useCallback, useEffect, useState } from "react";
import { Dices } from "lucide-react";
import { Button, CopyButton, DownloadButton, NumberInput, Pane, Select, Status, Toggle } from "@/components/ui/kit";

function randFloat() {
  const b = new Uint32Array(2);
  crypto.getRandomValues(b);
  return (b[0] * 2 ** 21 + (b[1] >>> 11)) / 2 ** 53;
}
function randInt(min: number, max: number) {
  const range = max - min + 1;
  if (range <= 2 ** 32) {
    const lim = Math.floor(2 ** 32 / range) * range;
    const b = new Uint32Array(1);
    do crypto.getRandomValues(b);
    while (b[0] >= lim);
    return min + (b[0] % range);
  }
  return min + Math.floor(randFloat() * range);
}

export default function RandomNumber() {
  const [min, setMin] = useState(1);
  const [max, setMax] = useState(100);
  const [count, setCount] = useState(10);
  const [decimals, setDecimals] = useState(0);
  const [unique, setUnique] = useState(false);
  const [sort, setSort] = useState<"none" | "asc" | "desc">("none");
  const [sep, setSep] = useState("\n");
  const [nums, setNums] = useState<number[]>([]);
  const [err, setErr] = useState("");

  const gen = useCallback(() => {
    setErr("");
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    const n = Math.max(1, Math.min(count || 1, 100000));
    if (unique && decimals === 0 && n > hi - lo + 1) {
      setErr(`Only ${hi - lo + 1} unique integers exist between ${lo} and ${hi}.`);
      return;
    }
    const out: number[] = [];
    const seen = new Set<number>();
    let guard = 0;
    while (out.length < n && guard++ < n * 50) {
      const v = decimals === 0 ? randInt(lo, hi) : +(lo + randFloat() * (hi - lo)).toFixed(decimals);
      if (unique && seen.has(v)) continue;
      seen.add(v);
      out.push(v);
    }
    if (sort === "asc") out.sort((a, b) => a - b);
    if (sort === "desc") out.sort((a, b) => b - a);
    setNums(out);
  }, [min, max, count, decimals, unique, sort]);

  useEffect(gen, [gen]);
  const text = nums.map((x) => x.toFixed(decimals)).join(sep);
  const sum = nums.reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <NumberInput label="Min" value={min} onChange={setMin} />
        <NumberInput label="Max" value={max} onChange={setMax} />
        <NumberInput label="How many" value={count} onChange={setCount} min={1} />
        <Select label="Decimals" value={decimals} onChange={setDecimals} options={[0, 1, 2, 3, 4, 6].map((d) => [d, String(d)] as [number, string])} />
        <Toggle checked={unique} onChange={setUnique} label="No repeats" />
        <Select label="Sort" value={sort} onChange={setSort} options={[["none", "Random order"], ["asc", "Ascending"], ["desc", "Descending"]]} />
        <Select label="Separator" value={sep} onChange={setSep} options={[["\n", "New line"], [", ", "Comma"], [" ", "Space"]]} />
        <Button variant="primary" onClick={gen} className="ml-auto"><Dices className="h-4 w-4" /> Generate</Button>
      </div>
      {err && <Status kind="error">{err}</Status>}
      {nums.length === 1 ? (
        <div className="grid place-items-center rounded-2xl border border-border bg-surface py-14 shadow-card">
          <span className="font-mono text-7xl font-bold tracking-tight text-accent tabular-nums">{text}</span>
        </div>
      ) : (
        <Pane title={`${nums.length} numbers · sum ${+sum.toFixed(decimals)} · mean ${nums.length ? +(sum / nums.length).toFixed(2) : 0}`} actions={<><CopyButton text={text} /><DownloadButton data={text} filename="numbers.txt" /></>}>
          <div className="flex max-h-[420px] flex-wrap gap-1.5 overflow-auto p-3">
            {nums.map((x, i) => (
              <span key={i} className="rounded-md bg-surface-2 px-2 py-1 font-mono text-[13px] tabular-nums">{x.toFixed(decimals)}</span>
            ))}
          </div>
        </Pane>
      )}
      <p className="text-xs text-faint">Uses crypto.getRandomValues with rejection sampling, so every value in the range is equally likely.</p>
    </div>
  );
}
