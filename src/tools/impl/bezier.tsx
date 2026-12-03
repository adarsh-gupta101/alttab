"use client";

import { useRef, useState } from "react";
import { Play } from "lucide-react";
import { Button, CopyButton, NumberInput, Pane } from "@/components/ui/kit";

const PRESETS: [string, number[]][] = [["linear", [0, 0, 1, 1]], ["ease", [0.25, 0.1, 0.25, 1]], ["ease-in", [0.42, 0, 1, 1]], ["ease-out", [0, 0, 0.58, 1]], ["ease-in-out", [0.42, 0, 0.58, 1]], ["easeOutBack", [0.34, 1.56, 0.64, 1]], ["easeInBack", [0.36, 0, 0.66, -0.56]], ["easeOutExpo", [0.16, 1, 0.3, 1]], ["easeInOutCirc", [0.85, 0, 0.15, 1]], ["easeOutQuint", [0.22, 1, 0.36, 1]], ["snappy", [0.2, 0.9, 0.1, 1]], ["material standard", [0.2, 0, 0, 1]]];
const S = 260;
const PAD = 60;

export default function Bezier() {
  const [p, setP] = useState([0.34, 1.56, 0.64, 1]);
  const [dur, setDur] = useState(900);
  const [run, setRun] = useState(0);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const toX = (v: number) => PAD + v * S;
  const toY = (v: number) => PAD + (1 - v) * S;
  const move = (e: React.PointerEvent) => {
    if (drag.current === null || !svg.current) return;
    const r = svg.current.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * (S + PAD * 2);
    const sy = ((e.clientY - r.top) / r.height) * (S + PAD * 2);
    const x = Math.min(1, Math.max(0, (sx - PAD) / S));
    const y = Math.min(1.8, Math.max(-0.8, 1 - (sy - PAD) / S));
    const n = [...p];
    n[drag.current * 2] = +x.toFixed(2);
    n[drag.current * 2 + 1] = +y.toFixed(2);
    setP(n);
  };
  const value = `cubic-bezier(${p.join(", ")})`;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
        <svg ref={svg} viewBox={`0 0 ${S + PAD * 2} ${S + PAD * 2}`} className="w-full touch-none select-none" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
          <rect x={PAD} y={PAD} width={S} height={S} fill="none" stroke="currentColor" strokeOpacity=".12" />
          <line x1={toX(0)} y1={toY(0)} x2={toX(1)} y2={toY(1)} stroke="currentColor" strokeOpacity=".15" strokeDasharray="4 4" />
          <line x1={toX(0)} y1={toY(0)} x2={toX(p[0])} y2={toY(p[1])} stroke="#ec4899" strokeWidth="2" />
          <line x1={toX(1)} y1={toY(1)} x2={toX(p[2])} y2={toY(p[3])} stroke="#06b6d4" strokeWidth="2" />
          <path d={`M${toX(0)} ${toY(0)} C${toX(p[0])} ${toY(p[1])} ${toX(p[2])} ${toY(p[3])} ${toX(1)} ${toY(1)}`} fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
          {[0, 1].map((i) => <circle key={i} cx={toX(p[i * 2])} cy={toY(p[i * 2 + 1])} r="11" fill={i ? "#06b6d4" : "#ec4899"} stroke="white" strokeWidth="3" className="cursor-grab" onPointerDown={(e) => { drag.current = i; (e.target as Element).setPointerCapture(e.pointerId); }} />)}
          <text x={PAD} y={PAD + S + 22} fontSize="11" fill="currentColor" opacity=".5">time →</text>
          <text x={PAD - 8} y={PAD - 10} fontSize="11" fill="currentColor" opacity=".5">progress</text>
        </svg>
      </div>
      <div className="space-y-4">
        <Pane title="CSS" actions={<CopyButton text={`transition-timing-function: ${value};`} />}><p className="p-4 font-mono text-[14px]">{value}</p></Pane>
        <div className="grid grid-cols-4 gap-2">{p.map((v, i) => <NumberInput key={i} label={["x1", "y1", "x2", "y2"][i]} value={v} onChange={(n) => setP(p.map((x, j) => (j === i ? n : x)))} step={0.01} className="w-full" />)}</div>
        <div className="flex flex-wrap gap-1.5">{PRESETS.map(([n, v]) => <button key={n} onClick={() => setP(v)} className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[12px] hover:border-accent">{n}</button>)}</div>
        <Pane title="Preview" actions={<><NumberInput label="ms" value={dur} onChange={setDur} min={100} max={5000} /><Button size="sm" variant="primary" onClick={() => setRun(run + 1)}><Play className="h-3.5 w-3.5" /> Play</Button></>}>
          <div className="space-y-3 p-4">
            <div className="relative h-10 rounded-lg bg-surface-2">
              <div key={`a${run}`} className="absolute top-1 h-8 w-8 rounded-lg bg-accent" style={{ animation: `bz-move ${dur}ms ${value} both` }} />
            </div>
            <div className="relative h-10 rounded-lg bg-surface-2">
              <div key={`b${run}`} className="absolute top-1 left-1 h-8 w-8 rounded-lg bg-[#94a3b8]" style={{ animation: `bz-move ${dur}ms linear both` }} />
            </div>
            <p className="text-xs text-faint">Top: your curve · Bottom: linear for comparison</p>
          </div>
        </Pane>
        <style>{`@keyframes bz-move { from { left: 4px } to { left: calc(100% - 36px) } }`}</style>
      </div>
    </div>
  );
}
