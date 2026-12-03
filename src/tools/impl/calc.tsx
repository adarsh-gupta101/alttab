"use client";

import { useState } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { CopyButton, NumberInput, Pane, Select, Status, TextInput } from "@/components/ui/kit";

const fmt = (n: number, d = 4) => (Number.isFinite(n) ? (+n.toFixed(d)).toLocaleString(undefined, { maximumFractionDigits: d }) : "-");

function Row({ k, v, copy = true }: { k: string; v: string; copy?: boolean }) {
  return (
    <tr className="group border-b border-border last:border-0">
      <td className="px-3.5 py-2 text-muted">{k}</td>
      <td className="px-3.5 py-2 text-right font-mono font-semibold tabular-nums">{v}</td>
      <td className="w-10">{copy && <span className="opacity-0 group-hover:opacity-100"><CopyButton text={v.replace(/,/g, "")} label="" /></span>}</td>
    </tr>
  );
}
const Big = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl border border-border bg-surface p-5 text-center shadow-card">
    <div className="text-[11px] tracking-wide text-faint uppercase">{label}</div>
    <div className="mt-1 font-mono text-3xl font-bold break-all text-accent">{value}</div>
  </div>
);

/* ───── rate limit ───── */
function Rate() {
  const [n, setN] = useState(1000);
  const [per, setPer] = useState(3600);
  const perSec = n / per;
  const units: [string, number][] = [["per second", 1], ["per minute", 60], ["per hour", 3600], ["per day", 86400], ["per 30-day month", 2592000]];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-4 shadow-card">
        <NumberInput value={n} onChange={setN} min={0} className="w-32" /> <span className="text-sm text-muted">requests</span>
        <Select value={per} onChange={setPer} options={units.map(([l, s]) => [s, l] as [number, string])} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Equivalent rates"><table className="w-full text-[13px]"><tbody>{units.map(([l, s]) => <Row key={l} k={l} v={fmt(perSec * s, 3)} />)}</tbody></table></Pane>
        <Pane title="Token bucket / spacing">
          <table className="w-full text-[13px]"><tbody>
            <Row k="One request every" v={perSec ? `${fmt(1000 / perSec, 2)} ms` : "-"} />
            <Row k="Refill rate (tokens/s)" v={fmt(perSec, 4)} />
            <Row k="Suggested burst (10 s of tokens)" v={fmt(Math.max(1, perSec * 10), 0)} />
            <Row k="Workers needed at 200 ms/request" v={fmt(Math.ceil(perSec * 0.2), 0)} />
          </tbody></table>
        </Pane>
      </div>
    </div>
  );
}

/* ───── clamp ───── */
function Clamp() {
  const [minPx, setMinPx] = useState(16);
  const [maxPx, setMaxPx] = useState(24);
  const [minVw, setMinVw] = useState(375);
  const [maxVw, setMaxVw] = useState(1440);
  const [base, setBase] = useState(16);
  const slope = (maxPx - minPx) / (maxVw - minVw);
  const intercept = minPx - slope * minVw;
  const r = (px: number) => `${+(px / base).toFixed(4)}rem`;
  const css = `clamp(${r(minPx)}, ${r(intercept)} + ${+(slope * 100).toFixed(4)}vw, ${r(maxPx)})`;
  const [vw, setVw] = useState(900);
  const at = Math.min(maxPx, Math.max(minPx, intercept + slope * vw));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-4 shadow-card sm:grid-cols-5">
        <NumberInput label="Min size px" value={minPx} onChange={setMinPx} />
        <NumberInput label="Max size px" value={maxPx} onChange={setMaxPx} />
        <NumberInput label="Min viewport" value={minVw} onChange={setMinVw} />
        <NumberInput label="Max viewport" value={maxVw} onChange={setMaxVw} />
        <NumberInput label="Root px" value={base} onChange={setBase} />
      </div>
      <Pane title="CSS" actions={<CopyButton text={`font-size: ${css};`} />}><p className="p-4 font-mono text-[14px]">font-size: {css};</p></Pane>
      <Pane title="Preview">
        <div className="space-y-3 p-4">
          <label className="flex items-center gap-3 text-[12px] text-muted">Viewport {vw}px <input type="range" min={320} max={1920} value={vw} onChange={(e) => setVw(+e.target.value)} className="flex-1 accent-[var(--accent)]" /> → <b className="text-fg">{at.toFixed(1)}px</b></label>
          <p style={{ fontSize: at }} className="font-semibold">The quick brown fox jumps over the lazy dog</p>
        </div>
      </Pane>
    </div>
  );
}

/* ───── px/rem ───── */
function Units({ dir }: { dir: "px-rem" | "rem-px" }) {
  const [base, setBase] = useState(16);
  const [val, setVal] = useState(dir === "px-rem" ? 24 : 1.5);
  const table = [4, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 128];
  const out = dir === "px-rem" ? `${+(val / base).toFixed(4)}rem` : `${+(val * base).toFixed(2)}px`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4 shadow-card">
          <NumberInput label={dir === "px-rem" ? "px" : "rem / em"} value={val} onChange={setVal} step={dir === "px-rem" ? 1 : 0.125} className="w-28" />
          <NumberInput label="Root font size px" value={base} onChange={setBase} />
        </div>
        <Big label={dir === "px-rem" ? "rem" : "px"} value={out} />
        <p className="text-xs text-faint">em is relative to the parent element&apos;s font size; rem always uses the root (&lt;html&gt;) size, {base}px here.</p>
      </div>
      <Pane title={`Quick reference (root ${base}px)`}>
        <div className="grid grid-cols-2 gap-px bg-border text-[13px]">
          {table.map((px) => <div key={px} className="flex justify-between bg-surface px-3.5 py-1.5 font-mono"><span>{px}px</span><span className="text-accent">{+(px / base).toFixed(4)}rem</span></div>)}
        </div>
      </Pane>
    </div>
  );
}

/* ───── aspect ───── */
function Aspect() {
  const [w, setW] = useState(1920);
  const [h, setH] = useState(1080);
  const [newW, setNewW] = useState(1280);
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const d = g(Math.round(w), Math.round(h)) || 1;
  const ratio = `${Math.round(w) / d}:${Math.round(h) / d}`;
  const PRESETS: [string, number, number][] = [["16:9", 16, 9], ["4:3", 4, 3], ["1:1", 1, 1], ["21:9", 21, 9], ["3:2", 3, 2], ["9:16", 9, 16], ["4:5", 4, 5], ["1.91:1 (OG)", 1.91, 1]];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <NumberInput label="Width" value={w} onChange={setW} className="w-28" /> <NumberInput label="Height" value={h} onChange={setH} className="w-28" />
        <div className="flex flex-wrap gap-1.5">{PRESETS.map(([l, a, b]) => <button key={l} onClick={() => setH(Math.round((w * b) / a))} className="rounded-full border border-border px-2.5 py-0.5 text-[12px] hover:border-accent">{l}</button>)}</div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Big label="Ratio" value={ratio} />
        <Big label="Decimal" value={fmt(w / h, 4)} />
        <Big label="CSS" value={`aspect-ratio: ${Math.round(w) / d} / ${Math.round(h) / d}`} />
      </div>
      <Pane title="Resize keeping the ratio">
        <div className="flex flex-wrap items-center gap-3 p-4"><NumberInput label="New width" value={newW} onChange={setNewW} className="w-28" /> <span className="text-sm">→ height <b className="font-mono">{fmt((newW * h) / w, 2)}</b> px</span><span className="text-sm text-muted">· padding-top hack: {fmt((h / w) * 100, 4)}%</span></div>
        <div className="flex justify-center p-4"><div className="grid max-h-48 place-items-center rounded-lg border-2 border-dashed border-accent bg-accent-soft text-sm font-semibold text-accent" style={{ aspectRatio: `${w} / ${h}`, width: Math.min(320, (192 * w) / h) }}>{ratio}</div></div>
      </Pane>
    </div>
  );
}

/* ───── db size ───── */
function DbSize() {
  const [rows, setRows] = useState(10_000_000);
  const [rowBytes, setRowBytes] = useState(200);
  const [indexes, setIndexes] = useState(3);
  const [idxBytes, setIdxBytes] = useState(24);
  const [growth, setGrowth] = useState(5);
  const [overhead, setOverhead] = useState(30);
  const data = rows * (rowBytes + 24) * (1 + overhead / 100);
  const idx = rows * indexes * (idxBytes + 16) * 1.3;
  const total = data + idx;
  const b = (n: number) => (n > 1e12 ? `${fmt(n / 1e12, 2)} TB` : n > 1e9 ? `${fmt(n / 1e9, 2)} GB` : `${fmt(n / 1e6, 1)} MB`);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2 rounded-xl border border-border bg-surface p-4 shadow-card">
        <NumberInput label="Rows" value={rows} onChange={setRows} className="w-40" />
        <NumberInput label="Average row size (bytes)" value={rowBytes} onChange={setRowBytes} />
        <NumberInput label="Number of indexes" value={indexes} onChange={setIndexes} />
        <NumberInput label="Average indexed key (bytes)" value={idxBytes} onChange={setIdxBytes} />
        <NumberInput label="Page/fill overhead %" value={overhead} onChange={setOverhead} />
        <NumberInput label="Monthly growth %" value={growth} onChange={setGrowth} />
        <p className="text-xs text-faint">Assumes ~24 bytes of row header (Postgres-like) and B-tree indexes at ~70% fill. Treat as an order-of-magnitude estimate.</p>
      </div>
      <div className="space-y-3">
        <Big label="Estimated total" value={b(total)} />
        <Pane title="Breakdown and growth"><table className="w-full text-[13px]"><tbody>
          <Row k="Table data" v={b(data)} /><Row k="Indexes" v={b(idx)} />
          {[6, 12, 24, 36].map((m) => <Row key={m} k={`In ${m} months`} v={b(total * (1 + growth / 100) ** m)} />)}
        </tbody></table></Pane>
      </div>
    </div>
  );
}

/* ───── k8s units ───── */
function parseCpu(s: string) {
  const t = s.trim();
  if (/m$/.test(t)) return parseFloat(t) / 1000;
  return parseFloat(t);
}
const MEM: Record<string, number> = { "": 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9, T: 1e12, Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4, m: 1e-3 };
function parseMem(s: string) {
  const m = s.trim().match(/^([\d.]+)\s*([kKMGT]i?|m)?$/);
  return m ? parseFloat(m[1]) * (MEM[m[2] ?? ""] ?? 1) : NaN;
}
function K8sUnits() {
  const [cpu, setCpu] = useState("250m");
  const [mem, setMem] = useState("512Mi");
  const [replicas, setReplicas] = useState(3);
  const c = parseCpu(cpu);
  const m = parseMem(mem);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Pane title="CPU">
        <div className="p-4"><TextInput value={cpu} onChange={(e) => setCpu(e.target.value)} className="w-full font-mono" /></div>
        <table className="w-full text-[13px]"><tbody>
          <Row k="Cores" v={fmt(c, 3)} /><Row k="Millicores" v={`${fmt(c * 1000, 0)}m`} /><Row k="% of one core" v={`${fmt(c * 100, 1)}%`} /><Row k={`× ${replicas} replicas`} v={`${fmt(c * replicas, 3)} cores`} />
        </tbody></table>
      </Pane>
      <Pane title="Memory">
        <div className="p-4"><TextInput value={mem} onChange={(e) => setMem(e.target.value)} className="w-full font-mono" /></div>
        <table className="w-full text-[13px]"><tbody>
          <Row k="Bytes" v={fmt(m, 0)} /><Row k="Mi (mebibytes)" v={`${fmt(m / 1024 ** 2, 2)}Mi`} /><Row k="Gi (gibibytes)" v={`${fmt(m / 1024 ** 3, 3)}Gi`} /><Row k="M (megabytes)" v={`${fmt(m / 1e6, 2)}M`} /><Row k="G (gigabytes)" v={`${fmt(m / 1e9, 3)}G`} /><Row k={`× ${replicas} replicas`} v={`${fmt((m * replicas) / 1024 ** 3, 2)}Gi`} />
        </tbody></table>
        {/^\d+m$/.test(mem.trim()) && <div className="p-3"><Status kind="error">“m” means milli-bytes for memory. You almost certainly meant “Mi”.</Status></div>}
      </Pane>
      <div className="lg:col-span-2"><NumberInput label="Replicas" value={replicas} onChange={setReplicas} min={1} /></div>
    </div>
  );
}

/* ───── cloud cost ───── */
const EC2: [string, number, number, number][] = [["t4g.micro", 2, 1, 0.0084], ["t4g.small", 2, 2, 0.0168], ["t4g.medium", 2, 4, 0.0336], ["t3.medium", 2, 4, 0.0416], ["t3.large", 2, 8, 0.0832], ["m7g.large", 2, 8, 0.0816], ["m7i.large", 2, 8, 0.1008], ["m7i.xlarge", 4, 16, 0.2016], ["c7g.xlarge", 4, 8, 0.145], ["r7g.large", 2, 16, 0.1071], ["m7i.2xlarge", 8, 32, 0.4032]];
function Cloud() {
  const [inst, setInst] = useState("t4g.small");
  const [count, setCount] = useState(2);
  const [hours, setHours] = useState(730);
  const [reqM, setReqM] = useState(5);
  const [durMs, setDurMs] = useState(120);
  const [memMb, setMemMb] = useState(512);
  const [s3Gb, setS3Gb] = useState(100);
  const [egressGb, setEgressGb] = useState(50);
  const i = EC2.find((x) => x[0] === inst)!;
  const ec2 = i[3] * hours * count;
  const gbs = reqM * 1e6 * (durMs / 1000) * (memMb / 1024);
  const lambda = Math.max(0, reqM - 1) * 0.2 + Math.max(0, gbs - 400000) * 0.0000166667;
  const s3 = s3Gb * 0.023;
  const egress = Math.max(0, egressGb - 100) * 0.09;
  const total = ec2 + lambda + s3 + egress;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
      <div className="space-y-3">
        <Pane title="EC2 (Linux, on-demand, us-east-1)"><div className="flex flex-wrap items-center gap-3 p-4"><Select value={inst} onChange={setInst} options={EC2.map(([n, c, m, p]) => [n, `${n} · ${c} vCPU · ${m} GiB · $${p}/h`] as [string, string])} /><NumberInput label="Instances" value={count} onChange={setCount} min={0} /><NumberInput label="Hours/month" value={hours} onChange={setHours} min={0} max={744} /></div></Pane>
        <Pane title="Lambda (x86)"><div className="flex flex-wrap items-center gap-3 p-4"><NumberInput label="Million requests" value={reqM} onChange={setReqM} min={0} /><NumberInput label="Avg duration ms" value={durMs} onChange={setDurMs} min={1} /><NumberInput label="Memory MB" value={memMb} onChange={setMemMb} min={128} max={10240} /></div></Pane>
        <Pane title="S3 & data transfer"><div className="flex flex-wrap items-center gap-3 p-4"><NumberInput label="S3 Standard GB" value={s3Gb} onChange={setS3Gb} min={0} /><NumberInput label="Internet egress GB" value={egressGb} onChange={setEgressGb} min={0} /></div></Pane>
      </div>
      <div className="space-y-3">
        <Big label="Estimated monthly total" value={`$${fmt(total, 2)}`} />
        <Pane title="Breakdown"><table className="w-full text-[13px]"><tbody><Row k="EC2" v={`$${fmt(ec2, 2)}`} /><Row k={`Lambda (${fmt(gbs, 0)} GB-s; free tier applied)`} v={`$${fmt(lambda, 2)}`} /><Row k="S3 storage" v={`$${fmt(s3, 2)}`} /><Row k="Egress (first 100 GB free)" v={`$${fmt(egress, 2)}`} /></tbody></table></Pane>
        <p className="text-xs text-faint">Rough public list prices for us-east-1 as of late 2026, before tax, support, EBS, requests and reserved/savings-plan discounts. Check the AWS Pricing Calculator before you budget.</p>
      </div>
    </div>
  );
}

/* ───── bytes ───── */
const BYTE_UNITS: [string, number][] = [["B", 1], ["KB", 1e3], ["MB", 1e6], ["GB", 1e9], ["TB", 1e12], ["PB", 1e15], ["KiB", 1024], ["MiB", 1024 ** 2], ["GiB", 1024 ** 3], ["TiB", 1024 ** 4], ["PiB", 1024 ** 5], ["bit", 1 / 8], ["Kbit", 125], ["Mbit", 125000], ["Gbit", 125000000]];
function Bytes() {
  const [v, setV] = useState(1);
  const [u, setU] = useState("GB");
  const bytes = v * (BYTE_UNITS.find((x) => x[0] === u)?.[1] ?? 1);
  const [speed, setSpeed] = useState(100);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex gap-2 rounded-xl border border-border bg-surface p-4 shadow-card"><NumberInput value={v} onChange={setV} className="w-36" /><Select value={u} onChange={setU} options={BYTE_UNITS.map(([n]) => [n, n] as [string, string])} /></div>
        <Pane title="Download time"><div className="flex items-center gap-2 p-4 text-sm"><NumberInput value={speed} onChange={setSpeed} min={0.1} /> Mbit/s → <b className="font-mono">{(() => { const s = (bytes * 8) / (speed * 1e6); return s < 60 ? `${fmt(s, 2)} s` : s < 3600 ? `${fmt(s / 60, 1)} min` : `${fmt(s / 3600, 2)} h`; })()}</b></div></Pane>
        <p className="text-xs text-faint">KB, MB, GB are decimal (1000). KiB, MiB, GiB are binary (1024). Windows shows binary values with decimal labels, which is why a “1 TB” disk shows 931 GB.</p>
      </div>
      <Pane title="All units"><table className="w-full text-[13px]"><tbody>{BYTE_UNITS.map(([n, f]) => <Row key={n} k={n} v={fmt(bytes / f, 6)} />)}</tbody></table></Pane>
    </div>
  );
}

/* ───── percent ───── */
function Percent() {
  const [a, setA] = useState(15);
  const [b, setB] = useState(200);
  const [x, setX] = useState(50);
  const [y, setY] = useState(80);
  const [p, setP] = useState(20);
  const [base, setBase] = useState(120);
  const card = (title: string, children: React.ReactNode, result: string) => (
    <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
      <div className="mb-2 text-[12px] font-semibold text-muted">{title}</div>
      <div className="flex flex-wrap items-center gap-2 text-sm">{children}<span className="ml-auto font-mono text-lg font-bold text-accent">{result}</span></div>
    </div>
  );
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {card("What is X% of Y?", <><NumberInput value={a} onChange={setA} />% of<NumberInput value={b} onChange={setB} /></>, fmt((a / 100) * b, 4))}
      {card("X is what % of Y?", <><NumberInput value={a} onChange={setA} />of<NumberInput value={b} onChange={setB} /></>, `${fmt((a / b) * 100, 4)}%`)}
      {card("Percentage change from X to Y", <><NumberInput value={x} onChange={setX} />→<NumberInput value={y} onChange={setY} /></>, `${y >= x ? "+" : ""}${fmt(((y - x) / x) * 100, 2)}%`)}
      {card("Increase / decrease by %", <><NumberInput value={base} onChange={setBase} />±<NumberInput value={p} onChange={setP} />%</>, `${fmt(base * (1 + p / 100), 2)} / ${fmt(base * (1 - p / 100), 2)}`)}
      {card("Ratio X : Y simplified", <><NumberInput value={x} onChange={setX} />:<NumberInput value={y} onChange={setY} /></>, (() => { const g = (m: number, n: number): number => (n ? g(n, m % n) : m); const d = g(Math.round(x), Math.round(y)) || 1; return `${Math.round(x) / d}:${Math.round(y) / d}`; })())}
      {card("Percentage difference", <><NumberInput value={x} onChange={setX} />vs<NumberInput value={y} onChange={setY} /></>, `${fmt((Math.abs(x - y) / ((x + y) / 2)) * 100, 2)}%`)}
    </div>
  );
}

/* ───── roman ───── */
const ROMAN: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
function toRoman(n: number) {
  let s = "";
  for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; }
  return s;
}
function fromRoman(s: string) {
  const map: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  const u = s.toUpperCase();
  let n = 0;
  for (let i = 0; i < u.length; i++) {
    const v = map[u[i]];
    if (!v) return NaN;
    n += map[u[i + 1]] > v ? -v : v;
  }
  return toRoman(n) === u ? n : NaN;
}
function Roman() {
  const [v, setV] = useState("2026");
  const isNum = /^\d+$/.test(v.trim());
  const out = isNum ? (+v >= 1 && +v <= 3999 ? toRoman(+v) : "1–3999 only") : (() => { const n = fromRoman(v.trim()); return Number.isNaN(n) ? "Not a valid numeral" : String(n); })();
  return (
    <div className="space-y-4">
      <TextInput value={v} onChange={(e) => setV(e.target.value)} placeholder="2026 or MMXXVI" className="!h-14 w-full text-center font-mono !text-2xl" />
      <Big label={isNum ? "Roman numeral" : "Number"} value={out} />
      <div className="flex flex-wrap justify-center gap-2 text-[13px] text-muted">{ROMAN.filter(([, r]) => r.length === 1).reverse().map(([n, r]) => <span key={r} className="rounded-lg border border-border bg-surface px-2.5 py-1 font-mono"><b className="text-fg">{r}</b> = {n}</span>)}</div>
    </div>
  );
}

/* ───── SLA ───── */
function Sla() {
  const [sla, setSla] = useState(99.9);
  const [services, setServices] = useState("99.99, 99.95, 99.9");
  const down = 1 - sla / 100;
  const periods: [string, number][] = [["Per day", 86400], ["Per week", 604800], ["Per month (30 d)", 2592000], ["Per quarter", 7776000], ["Per year", 31536000]];
  const dur = (s: number) => (s < 60 ? `${fmt(s, 2)} s` : s < 3600 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : s < 86400 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${fmt(s / 86400, 2)} days`);
  const parts = services.split(/[,\s]+/).map(Number).filter((n) => n > 0 && n <= 100);
  const composite = parts.reduce((a, b) => a * (b / 100), 1) * 100;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <NumberInput label="Availability %" value={sla} onChange={setSla} step={0.001} className="w-28" />
        {[99, 99.5, 99.9, 99.95, 99.99, 99.999].map((n) => <button key={n} onClick={() => setSla(n)} className={clsx("rounded-full border px-3 py-1 text-[12.5px]", sla === n ? "border-accent bg-accent-soft" : "border-border")}>{n}%{n === 99.9 ? " (three nines)" : n === 99.99 ? " (four)" : n === 99.999 ? " (five)" : ""}</button>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Allowed downtime"><table className="w-full text-[13px]"><tbody>{periods.map(([l, s]) => <Row key={l} k={l} v={dur(s * down)} copy={false} />)}</tbody></table></Pane>
        <Pane title="Composite availability (services in series)">
          <div className="space-y-2 p-4">
            <TextInput value={services} onChange={(e) => setServices(e.target.value)} className="w-full font-mono" placeholder="99.99, 99.95, 99.9" />
            <p className="text-sm">If every dependency must be up: <b className="font-mono text-accent">{fmt(composite, 4)}%</b> → {dur(31536000 * (1 - composite / 100))} down per year.</p>
            <p className="text-xs text-faint">Chaining dependencies multiplies their availabilities, so the whole is always less available than its weakest part.</p>
          </div>
        </Pane>
      </div>
    </div>
  );
}

export default function Calc({ preset }: ToolProps) {
  const kind = (preset?.kind as string) ?? "percent";
  const map: Record<string, React.ReactNode> = {
    rate: <Rate />, clamp: <Clamp />, "px-rem": <Units dir="px-rem" />, "rem-px": <Units dir="rem-px" />, aspect: <Aspect />, dbsize: <DbSize />, "k8s-units": <K8sUnits />, cloud: <Cloud />, bytes: <Bytes />, percent: <Percent />, roman: <Roman />, sla: <Sla />,
  };
  return <>{map[kind] ?? <Percent />}</>;
}
