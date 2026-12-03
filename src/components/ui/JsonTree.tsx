"use client";

import { useState } from "react";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";

type J = unknown;

function Scalar({ v }: { v: J }) {
  if (v === null) return <span className="text-[oklch(0.65_0.16_50)]">null</span>;
  if (typeof v === "string") return <span className="break-all text-[oklch(0.6_0.14_150)]">&quot;{v}&quot;</span>;
  if (typeof v === "number" || typeof v === "boolean") return <span className="text-[oklch(0.65_0.16_50)]">{String(v)}</span>;
  return null;
}

function Node({ k, v, depth, defaultOpen }: { k?: string | number; v: J; depth: number; defaultOpen: number }) {
  const isObj = v !== null && typeof v === "object";
  const [open, setOpen] = useState(depth < defaultOpen);
  const key =
    k === undefined ? null : typeof k === "number" ? <span className="text-faint">{k}: </span> : <span className="text-[oklch(0.58_0.17_260)]">&quot;{k}&quot;: </span>;
  if (!isObj)
    return (
      <div className="pl-5">
        {key}
        <Scalar v={v} />
      </div>
    );
  const entries = Array.isArray(v) ? v.map((x, i) => [i, x] as const) : Object.entries(v as object);
  const [o, c] = Array.isArray(v) ? ["[", "]"] : ["{", "}"];
  return (
    <div>
      <button onClick={() => setOpen(!open)} className="group flex items-center text-left hover:bg-surface-3/60">
        <ChevronRight className={clsx("h-3.5 w-3.5 text-faint transition-transform", open && "rotate-90")} />
        <span className="ml-1.5">
          {key}
          <span className="text-muted">{o}</span>
          {!open && (
            <span className="text-faint">
              {" "}
              {entries.length} {Array.isArray(v) ? (entries.length === 1 ? "item" : "items") : entries.length === 1 ? "key" : "keys"} {c}
            </span>
          )}
        </span>
      </button>
      {open && (
        <div className="ml-[7px] border-l border-border pl-2">
          {entries.map(([ek, ev]) => (
            <Node key={String(ek)} k={ek} v={ev} depth={depth + 1} defaultOpen={defaultOpen} />
          ))}
        </div>
      )}
      {open && <div className="pl-5 text-muted">{c}</div>}
    </div>
  );
}

export function JsonTree({ data, defaultOpen = 2 }: { data: J; defaultOpen?: number }) {
  return (
    <div className="p-3 font-mono text-[12.5px] leading-6">
      <Node v={data} depth={0} defaultOpen={defaultOpen} />
    </div>
  );
}
