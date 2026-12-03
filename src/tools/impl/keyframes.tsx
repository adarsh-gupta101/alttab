"use client";

import { useMemo, useState } from "react";
import { Play } from "lucide-react";
import { Button, CopyButton, NumberInput, Pane, Select, TextInput } from "@/components/ui/kit";

const PRESETS: Record<string, string> = {
  "fade-in": "0% { opacity: 0; }\n100% { opacity: 1; }",
  "slide-up": "0% { opacity: 0; transform: translateY(24px); }\n100% { opacity: 1; transform: translateY(0); }",
  "pop": "0% { transform: scale(0.6); opacity: 0; }\n70% { transform: scale(1.08); opacity: 1; }\n100% { transform: scale(1); }",
  "bounce": "0%, 100% { transform: translateY(0); animation-timing-function: cubic-bezier(0.8, 0, 1, 1); }\n50% { transform: translateY(-40%); animation-timing-function: cubic-bezier(0, 0, 0.2, 1); }",
  "shake": "0%, 100% { transform: translateX(0); }\n20%, 60% { transform: translateX(-8px); }\n40%, 80% { transform: translateX(8px); }",
  "spin": "from { transform: rotate(0deg); }\nto { transform: rotate(360deg); }",
  "pulse": "0%, 100% { opacity: 1; transform: scale(1); }\n50% { opacity: 0.6; transform: scale(0.95); }",
  "wiggle": "0%, 100% { transform: rotate(-4deg); }\n50% { transform: rotate(4deg); }",
  "heartbeat": "0%, 28%, 70% { transform: scale(1); }\n14%, 42% { transform: scale(1.25); }",
  "flip": "0% { transform: perspective(400px) rotateY(0); }\n100% { transform: perspective(400px) rotateY(360deg); }",
  "shimmer": "0% { background-position: -200% 0; }\n100% { background-position: 200% 0; }",
  "float": "0%, 100% { transform: translateY(0); }\n50% { transform: translateY(-12px); }",
};

export default function Keyframes() {
  const [name, setName] = useState("slide-up");
  const [frames, setFrames] = useState(PRESETS["slide-up"]);
  const [dur, setDur] = useState(600);
  const [delay, setDelay] = useState(0);
  const [ease, setEase] = useState("cubic-bezier(0.16, 1, 0.3, 1)");
  const [iter, setIter] = useState("1");
  const [dir, setDir] = useState("normal");
  const [fill, setFill] = useState("both");
  const [run, setRun] = useState(0);
  const animName = name.replace(/[^\w-]/g, "") || "my-animation";
  const css = useMemo(() => `@keyframes ${animName} {\n${frames.split("\n").map((l) => "  " + l).join("\n")}\n}\n\n.element {\n  animation: ${animName} ${dur}ms ${ease} ${delay}ms ${iter} ${dir} ${fill};\n}`, [animName, frames, dur, ease, delay, iter, dir, fill]);
  const shimmer = name === "shimmer";
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">{Object.keys(PRESETS).map((k) => <button key={k} onClick={() => { setName(k); setFrames(PRESETS[k]); setIter(["spin", "pulse", "float", "wiggle", "shimmer", "heartbeat"].includes(k) ? "infinite" : "1"); setRun(run + 1); }} className={`rounded-full border px-2.5 py-0.5 text-[12px] ${name === k ? "border-accent bg-accent-soft" : "border-border"}`}>{k}</button>)}</div>
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface p-3 shadow-card">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="animation name" className="col-span-2 font-mono" />
          <NumberInput label="Duration ms" value={dur} onChange={setDur} min={50} max={10000} />
          <NumberInput label="Delay ms" value={delay} onChange={setDelay} min={0} max={10000} />
          <Select label="Easing" value={ease} onChange={setEase} options={[["linear", "linear"], ["ease", "ease"], ["ease-in-out", "ease-in-out"], ["cubic-bezier(0.16, 1, 0.3, 1)", "expo out"], ["cubic-bezier(0.34, 1.56, 0.64, 1)", "back out"], ["steps(8)", "steps(8)"]]} />
          <Select label="Repeat" value={iter} onChange={setIter} options={[["1", "once"], ["2", "twice"], ["3", "3×"], ["infinite", "infinite"]]} />
          <Select label="Direction" value={dir} onChange={setDir} options={["normal", "reverse", "alternate", "alternate-reverse"].map((x) => [x, x] as [string, string])} />
          <Select label="Fill" value={fill} onChange={setFill} options={["none", "forwards", "backwards", "both"].map((x) => [x, x] as [string, string])} />
        </div>
        <Pane title="Keyframes (edit freely)"><textarea value={frames} onChange={(e) => setFrames(e.target.value)} rows={8} spellCheck={false} className="w-full bg-transparent p-3.5 font-mono text-[12.5px] outline-none" /></Pane>
      </div>
      <div className="space-y-3">
        <div className="relative grid h-64 place-items-center overflow-hidden rounded-2xl border border-border bg-surface-2">
          <style>{`@keyframes ${animName} { ${frames} }`}</style>
          <div key={run} className="grid h-24 w-24 place-items-center rounded-2xl text-sm font-semibold text-white shadow-lg" style={{ background: shimmer ? "linear-gradient(90deg,#6d5cff 25%,#a5b4fc 50%,#6d5cff 75%)" : "#6d5cff", backgroundSize: shimmer ? "200% 100%" : undefined, animation: `${animName} ${dur}ms ${ease} ${delay}ms ${iter} ${dir} ${fill}` }}>alttab</div>
          <Button size="sm" className="absolute right-3 bottom-3" onClick={() => setRun(run + 1)}><Play className="h-3.5 w-3.5" /> Replay</Button>
        </div>
        <Pane title="CSS" actions={<CopyButton text={css} />}><pre className="overflow-x-auto p-4 font-mono text-[12.5px]">{css}</pre></Pane>
        <p className="text-xs text-faint">Animate transform and opacity where possible: they run on the GPU and don&apos;t trigger layout. Respect prefers-reduced-motion.</p>
      </div>
    </div>
  );
}
