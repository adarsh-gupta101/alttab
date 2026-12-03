"use client";

import Link from "next/link";
import { Menu, Search, ShieldCheck } from "lucide-react";
import { TOOL_COUNT } from "@/lib/registry";
import { ThemeToggle } from "./ThemeToggle";
import { useShell } from "./ShellContext";

export function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label="alttab home">
      <span className="tile tile-sm transition-transform duration-300 group-hover:-rotate-6" style={{ "--h": 275 } as React.CSSProperties}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12h12M12 7l5 5-5 5M20 6v12" />
        </svg>
      </span>
      <span className="text-[17px] font-semibold tracking-tight">
        alt<span className="text-accent">tab</span>
      </span>
    </Link>
  );
}

export function TopBar() {
  const { setDrawerOpen, setPaletteOpen } = useShell();
  return (
    <header className="sticky top-0 z-40 h-14 border-b border-border bg-bg/80 backdrop-blur-xl">
      <div className="flex h-full items-center gap-3 px-4">
        <button
          className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-3 lg:hidden"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open tool list"
        >
          <Menu className="h-5 w-5" />
        </button>
        <Logo />
        <div className="flex flex-1 justify-center px-2">
          <button
            onClick={() => setPaletteOpen(true)}
            className="group flex h-9 w-full max-w-md items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm text-faint shadow-card transition hover:border-border-strong"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 truncate text-left">Search {TOOL_COUNT} tools…</span>
            <kbd className="hidden rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted sm:inline">Ctrl K</kbd>
          </button>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-muted md:flex">
          <ShieldCheck className="h-3.5 w-3.5 text-ok" />
          Runs locally
        </span>
        <ThemeToggle />
      </div>
    </header>
  );
}
