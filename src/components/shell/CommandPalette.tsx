"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { CornerDownLeft, Search } from "lucide-react";
import { CATEGORY_MAP, POPULAR_TOOLS, searchTools, TOOL_COUNT, getTool, type ToolDef } from "@/lib/registry";
import { useRecent } from "@/lib/storage";
import { ToolTile } from "../ToolTile";
import { useShell } from "./ShellContext";

export function CommandPalette() {
  const { paletteOpen, setPaletteOpen } = useShell();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { recent } = useRecent();

  const items: ToolDef[] = useMemo(() => {
    if (q.trim()) return searchTools(q).slice(0, 50);
    const rec = recent.map(getTool).filter(Boolean) as ToolDef[];
    return [...rec, ...POPULAR_TOOLS.filter((t) => !recent.includes(t.slug))].slice(0, 14);
  }, [q, recent]);

  useEffect(() => {
    if (paletteOpen) {
      setQ("");
      setSel(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [paletteOpen]);

  useEffect(() => setSel(0), [q]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  if (!paletteOpen) return null;

  function go(t: ToolDef | undefined) {
    if (!t) return;
    setPaletteOpen(false);
    router.push(`/${t.slug}`);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]">
      <div className="absolute inset-0 bg-black/35 backdrop-blur-sm" onClick={() => setPaletteOpen(false)} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-4.5 w-4.5 text-faint" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(s + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(s - 1, 0));
              } else if (e.key === "Enter") {
                go(items[sel]);
              } else if (e.key === "Escape") {
                setPaletteOpen(false);
              }
            }}
            placeholder={`Search ${TOOL_COUNT} tools…`}
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
          />
          <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px] text-faint">Esc</kbd>
        </div>
        <div ref={listRef} className="max-h-[55vh] overflow-y-auto p-2">
          {!q.trim() && <p className="px-2 pt-1 pb-2 text-[11px] font-medium tracking-wide text-faint uppercase">{recent.length ? "Recent & popular" : "Popular"}</p>}
          {items.length === 0 && <p className="px-3 py-10 text-center text-sm text-muted">No tools match “{q}”.</p>}
          {items.map((t, i) => (
            <button
              key={t.slug}
              data-idx={i}
              onMouseMove={() => setSel(i)}
              onClick={() => go(t)}
              className={clsx("flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left", i === sel ? "bg-accent-soft" : "")}
            >
              <ToolTile tool={t} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{t.name}</span>
                <span className="block truncate text-xs text-muted">{t.description}</span>
              </span>
              <span className="hidden shrink-0 text-[11px] text-faint sm:block">{CATEGORY_MAP[t.category].short}</span>
              {i === sel && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-faint" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
