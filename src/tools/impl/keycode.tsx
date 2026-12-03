"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { CopyButton } from "@/components/ui/kit";

interface K {
  key: string;
  code: string;
  keyCode: number;
  which: number;
  location: number;
  mods: string[];
  repeat: boolean;
  t: number;
}

export default function Keycode() {
  const [k, setK] = useState<K | null>(null);
  const [hist, setHist] = useState<K[]>([]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (!(e.ctrlKey && (e.key === "k" || e.key === "K"))) e.preventDefault();
      const v: K = { key: e.key, code: e.code, keyCode: e.keyCode, which: e.which, location: e.location, mods: [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean) as string[], repeat: e.repeat, t: Date.now() };
      setK(v);
      setHist((h) => [v, ...h].slice(0, 12));
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  const LOC = ["Standard", "Left", "Right", "Numpad"];
  const label = k ? (k.key === " " ? "Space" : k.key.length === 1 ? k.key.toUpperCase() : k.key) : "";
  const handler = k ? `if (event.key === ${JSON.stringify(k.key)}${k.mods.length ? " && " + k.mods.map((m) => `event.${m.toLowerCase()}Key`).join(" && ") : ""}) {\n  // …\n}` : "";

  return (
    <div className="space-y-4">
      <div className="grid min-h-[260px] place-items-center rounded-2xl border border-border bg-surface p-8 text-center shadow-card">
        {k ? (
          <div key={k.t} className="animate-[pop_.2s_ease-out]">
            <div className="flex items-center justify-center gap-2">
              {k.mods.map((m) => <span key={m} className="rounded-lg border-b-4 border-border-strong bg-surface-3 px-3 py-2 text-sm font-semibold">{m}</span>)}
              <span className="min-w-20 rounded-xl border-b-4 border-accent bg-accent-soft px-6 py-4 text-4xl font-bold text-accent">{label}</span>
            </div>
            <div className="mt-4 font-mono text-6xl font-bold tabular-nums">{k.keyCode}</div>
            <div className="text-xs text-faint">event.keyCode (deprecated, but still everywhere)</div>
          </div>
        ) : (
          <p className="text-lg text-muted">Press any key…</p>
        )}
      </div>
      <style>{`@keyframes pop{from{transform:scale(.9);opacity:.4}to{transform:scale(1);opacity:1}}`}</style>
      {k && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[["event.key", JSON.stringify(k.key)], ["event.code", JSON.stringify(k.code)], ["event.keyCode", String(k.keyCode)], ["event.which", String(k.which)], ["event.location", `${k.location} (${LOC[k.location]})`], ["Modifiers", k.mods.join(" + ") || "none"], ["event.repeat", String(k.repeat)], ["Unicode", k.key.length === 1 ? `U+${k.key.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}` : "-"]].map(([a, b]) => (
            <div key={a} className="rounded-xl border border-border bg-surface p-3 shadow-card">
              <div className="flex items-center justify-between font-mono text-[11.5px] text-faint">{a}<CopyButton text={b} label="" /></div>
              <div className="mt-0.5 font-mono text-[15px] font-semibold">{b}</div>
            </div>
          ))}
        </div>
      )}
      {k && <pre className="rounded-xl border border-border bg-surface p-3.5 font-mono text-[12.5px]">{handler}</pre>}
      {hist.length > 1 && (
        <div className="flex flex-wrap gap-1.5">{hist.map((h, i) => <span key={h.t} className={clsx("rounded-md border border-border px-2 py-0.5 font-mono text-[12px]", i === 0 && "border-accent")}>{h.code}</span>)}</div>
      )}
      <p className="text-xs text-faint">Use event.key for the character typed (layout-aware) and event.code for the physical key (good for games and shortcuts).</p>
    </div>
  );
}
