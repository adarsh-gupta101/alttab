"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ChevronRight, Clock, Search, Star, X } from "lucide-react";
import { CATEGORIES, getTool, searchTools, TOOLS, type CategoryId, type ToolDef } from "@/lib/registry";
import { useFavorites, useRecent } from "@/lib/storage";
import { CategoryTile, ToolTile } from "../ToolTile";
import { useShell } from "./ShellContext";

const BY_CAT: Record<string, ToolDef[]> = {};
for (const t of TOOLS) (BY_CAT[t.category] ??= []).push(t);

function SideLink({ tool, active }: { tool: ToolDef; active: boolean }) {
  return (
    <Link
      href={`/${tool.slug}`}
      data-active={active || undefined}
      className={clsx(
        "flex items-center gap-2.5 rounded-md py-1.5 pr-2 pl-2 text-[13px] transition-colors",
        active ? "bg-accent-soft font-medium text-fg" : "text-muted hover:bg-surface-3 hover:text-fg",
      )}
    >
      <ToolTile tool={tool} size="xs" />
      <span className="truncate">{tool.name}</span>
    </Link>
  );
}

function SidebarBody() {
  const pathname = usePathname();
  const activeSlug = pathname.split("/")[1] ?? "";
  const activeTool = getTool(activeSlug);
  const activeCat = activeTool?.category ?? (pathname.startsWith("/category/") ? (pathname.split("/")[2] as CategoryId) : undefined);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(() => new Set(activeCat ? [activeCat] : []));
  const { favorites } = useFavorites();
  const { recent } = useRecent();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeCat) setOpen((s) => (s.has(activeCat) ? s : new Set(s).add(activeCat)));
  }, [activeCat]);

  useEffect(() => {
    const el = scrollRef.current?.querySelector("[data-active]");
    el?.scrollIntoView({ block: "nearest" });
  }, [activeSlug]);

  const results = useMemo(() => (query.trim() ? searchTools(query) : null), [query]);
  const favTools = favorites.map(getTool).filter(Boolean) as ToolDef[];
  const recentTools = recent.map(getTool).filter(Boolean).slice(0, 5) as ToolDef[];

  function toggle(id: string) {
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  return (
    <div className="flex h-full flex-col">
      <div className="p-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tools"
            className="h-8 w-full rounded-md border border-border bg-surface pr-7 pl-8 text-[13px] outline-none placeholder:text-faint focus:border-accent"
          />
          {query && (
            <button onClick={() => setQuery("")} className="absolute top-1/2 right-2 -translate-y-1/2 text-faint hover:text-fg" aria-label="Clear filter">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-2 pb-6">
        {results ? (
          <div className="space-y-0.5">
            <p className="px-2 pt-1 pb-2 text-[11px] font-medium tracking-wide text-faint uppercase">{results.length} matches</p>
            {results.slice(0, 80).map((t) => (
              <SideLink key={t.slug} tool={t} active={t.slug === activeSlug} />
            ))}
          </div>
        ) : (
          <>
            {favTools.length > 0 && (
              <Section icon={<Star className="h-3.5 w-3.5 fill-warn text-warn" />} title="Favorites">
                {favTools.map((t) => (
                  <SideLink key={t.slug} tool={t} active={t.slug === activeSlug} />
                ))}
              </Section>
            )}
            {recentTools.length > 0 && (
              <Section icon={<Clock className="h-3.5 w-3.5" />} title="Recent">
                {recentTools.map((t) => (
                  <SideLink key={t.slug} tool={t} active={t.slug === activeSlug} />
                ))}
              </Section>
            )}
            <p className="px-2 pt-2 pb-1.5 text-[11px] font-medium tracking-wide text-faint uppercase">All tools</p>
            {CATEGORIES.map((c) => {
              const isOpen = open.has(c.id);
              const list = BY_CAT[c.id] ?? [];
              return (
                <div key={c.id}>
                  <button
                    onClick={() => toggle(c.id)}
                    className={clsx(
                      "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors hover:bg-surface-3",
                      activeCat === c.id ? "text-fg" : "text-fg/85",
                    )}
                  >
                    <CategoryTile id={c.id} size="xs" />
                    <span className="flex-1 truncate text-left">{c.short}</span>
                    <span className="text-[11px] tabular-nums text-faint">{list.length}</span>
                    <ChevronRight className={clsx("h-3.5 w-3.5 text-faint transition-transform", isOpen && "rotate-90")} />
                  </button>
                  {isOpen && (
                    <div className="mt-0.5 mb-1.5 ml-[18px] space-y-0.5 border-l border-border pl-2">
                      {list.map((t) => (
                        <SideLink key={t.slug} tool={t} active={t.slug === activeSlug} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="mb-2">
      <p className="flex items-center gap-1.5 px-2 pt-1 pb-1.5 text-[11px] font-medium tracking-wide text-faint uppercase">
        {icon}
        {title}
      </p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

export function Sidebar() {
  const { drawerOpen, setDrawerOpen } = useShell();
  const pathname = usePathname();
  useEffect(() => setDrawerOpen(false), [pathname, setDrawerOpen]);

  return (
    <>
      <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-[268px] shrink-0 border-r border-border bg-bg lg:block">
        <SidebarBody />
      </aside>
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[290px] max-w-[85vw] border-r border-border bg-bg shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <span className="font-semibold">All tools</span>
              <button onClick={() => setDrawerOpen(false)} className="text-muted" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="h-[calc(100%-3.5rem)]">
              <SidebarBody />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
