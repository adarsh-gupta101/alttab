"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowRight, LayoutGrid, List, Lock, Search, ShieldCheck, Sparkles, WifiOff, X } from "lucide-react";
import { CATEGORIES, getTool, searchTools, SPOTLIGHT_TOOLS, TOOLS, TOOL_COUNT, type CategoryId, type ToolDef } from "@/lib/registry";
import { usePref } from "@/lib/storage";
import { CategoryTile, ToolTile } from "../ToolTile";
import { ToolCard, ToolRow } from "../ToolCard";
import { HeroFloaters } from "./HeroFloaters";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const FEATURED = [
  "json-formatter", "jwt-decoder", "base64-encode-decode", "regex-tester", "unix-timestamp-converter", "json-to-typescript",
  "curl-to-code", "text-diff", "uuid-generator", "sql-formatter", "hash-generator", "color-converter",
].map((s) => getTool(s)!).filter(Boolean);

const QUICK = ["json formatter", "jwt", "base64", "csv to json", "cron", "uuid", "regex", "sha256"];
const PLACEHOLDERS = ["json to typescript", "decode a jwt", "csv to json", "cron explainer", "sha256 hash", "curl to python", "thread dump"];

const BY_CAT: Record<string, ToolDef[]> = {};
for (const t of TOOLS) (BY_CAT[t.category] ??= []).push(t);

export function Home() {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [view, setView] = usePref<"compact" | "cards">("home-view", "compact");
  const [ph, setPh] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // rotating placeholder
  useEffect(() => {
    const id = setInterval(() => setPh((p) => (p + 1) % PLACEHOLDERS.length), 2600);
    return () => clearInterval(id);
  }, []);

  const filtering = query.trim() !== "" || cat !== "all";
  const pool = cat === "all" ? TOOLS : BY_CAT[cat];
  const results = useMemo(() => (query.trim() ? searchTools(query, pool) : pool), [query, pool]);

  /* ── Hero intro + counters + scroll reveals ── */
  useGSAP(
    () => {
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        gsap.set("[data-hero]", { opacity: 1 });
        return;
      }
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo("[data-hero='pill']", { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6 })
        .fromTo("[data-hero='line']", { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.9, stagger: 0.12 }, "-=0.35")
        .fromTo("[data-hero='sub']", { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7 }, "-=0.55")
        .fromTo("[data-hero='search']", { y: 18, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.8 }, "-=0.5")
        .fromTo("[data-hero='chip']", { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.04 }, "-=0.5")
        .fromTo("[data-hero='stat']", { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.07 }, "-=0.35");

      document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        const end = Number(el.dataset.count);
        const obj = { v: 0 };
        gsap.to(obj, { v: end, duration: 1.6, delay: 0.6, ease: "power2.out", onUpdate: () => (el.textContent = Math.round(obj.v).toString()) });
      });

      ScrollTrigger.batch("[data-reveal]", {
        start: "top 92%",
        once: true,
        onEnter: (els) => gsap.fromTo(els, { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.08, ease: "power3.out", overwrite: true }),
      });
    },
    { scope: root },
  );

  /* ── Animate results when the filter changes ── */
  useGSAP(
    () => {
      if (!filtering || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const items = resultsRef.current?.querySelectorAll("[data-card],[data-row]");
      if (!items?.length) return;
      gsap.fromTo(Array.from(items).slice(0, 48), { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, stagger: 0.012, ease: "power2.out", overwrite: true });
    },
    { dependencies: [query, cat, view], scope: resultsRef },
  );

  function scrollToResults() {
    const el = document.getElementById("directory");
    if (el && el.getBoundingClientRect().top > 200) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div ref={root}>
      {/* ───────────── Hero ───────────── */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="dot-grid fade-mask absolute inset-0" />
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[820px] -translate-x-1/2 rounded-full bg-accent/15 blur-[120px]" />
        <HeroFloaters />
        <div className="relative mx-auto flex max-w-3xl flex-col items-center px-4 pt-16 pb-14 text-center sm:pt-24 sm:pb-20">
          <span data-hero="pill" className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-surface/80 px-3 py-1 text-xs font-medium text-muted shadow-card backdrop-blur">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
            </span>
            100% in your browser · No sign-up · No uploads
          </span>
          <h1 className="text-[40px] leading-[1.05] font-bold tracking-tight sm:text-6xl">
            <span className="block overflow-hidden pb-1">
              <span data-hero="line" className="block">
                {TOOL_COUNT} developer tools.
              </span>
            </span>
            <span className="block overflow-hidden pb-2">
              <span data-hero="line" className="text-gradient block">
                Nothing leaves your browser.
              </span>
            </span>
          </h1>
          <p data-hero="sub" className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted sm:text-base">
            Formatters, converters, encoders, generators and private log analysers, all in one fast and clean place. Press{" "}
            <kbd className="rounded border border-border bg-surface px-1.5 font-mono text-xs">Alt</kbd> +{" "}
            <kbd className="rounded border border-border bg-surface px-1.5 font-mono text-xs">Tab</kbd> back here whenever you need one.
          </p>

          {/* Search */}
          <div data-hero="search" className="mt-8 w-full max-w-xl">
            <div className="group relative rounded-2xl bg-gradient-to-r from-accent/40 via-fuchsia-400/30 to-orange-300/40 p-[1.5px] shadow-[0_10px_40px_-12px] shadow-accent/40 transition focus-within:from-accent focus-within:via-fuchsia-400 focus-within:to-orange-300">
              <div className="flex items-center gap-3 rounded-[14.5px] bg-surface px-4">
                <Search className="h-5 w-5 text-faint transition group-focus-within:text-accent" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    scrollToResults();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && results[0]) window.location.href = `/${results[0].slug}`;
                    if (e.key === "Escape") setQuery("");
                  }}
                  placeholder={`Try “${PLACEHOLDERS[ph]}”`}
                  aria-label="Search tools"
                  className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
                />
                {query ? (
                  <button onClick={() => setQuery("")} className="text-faint hover:text-fg" aria-label="Clear">
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <kbd className="hidden rounded-md border border-border bg-surface-2 px-2 py-1 font-mono text-[11px] text-muted sm:block">Ctrl K</kbd>
                )}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {QUICK.map((q) => (
                <button
                  key={q}
                  data-hero="chip"
                  onClick={() => {
                    setQuery(q);
                    setCat("all");
                    setTimeout(scrollToResults, 30);
                  }}
                  className="rounded-full border border-border bg-surface/70 px-3 py-1 text-[12.5px] text-muted backdrop-blur transition hover:border-accent/50 hover:text-fg"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Stats */}
          <div className="mt-10 grid w-full max-w-lg grid-cols-4 gap-2 text-center">
            {[
              { n: TOOL_COUNT, l: "tools" },
              { n: CATEGORIES.length, l: "categories" },
              { n: 0, l: "uploads" },
              { n: 0, l: "sign-ups" },
            ].map((s) => (
              <div key={s.l} data-hero="stat">
                <div className="text-2xl font-bold tabular-nums sm:text-3xl" data-count={s.n}>
                  {s.n}
                </div>
                <div className="text-[11.5px] text-faint">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────────── Filter bar ───────────── */}
      <div id="directory" className="sticky top-14 z-30 scroll-mt-14 border-b border-border bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none]">
            <Chip active={cat === "all"} onClick={() => setCat("all")}>
              All <span className="tabular-nums opacity-60">{TOOL_COUNT}</span>
            </Chip>
            {CATEGORIES.map((c) => (
              <Chip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? "all" : c.id)}>
                {c.short} <span className="tabular-nums opacity-60">{BY_CAT[c.id]?.length ?? 0}</span>
              </Chip>
            ))}
          </div>
          <div className="flex shrink-0 rounded-lg border border-border bg-surface p-0.5">
            <ViewBtn active={view === "compact"} onClick={() => setView("compact")} label="Compact list">
              <List className="h-4 w-4" />
            </ViewBtn>
            <ViewBtn active={view === "cards"} onClick={() => setView("cards")} label="Cards">
              <LayoutGrid className="h-4 w-4" />
            </ViewBtn>
          </div>
        </div>
      </div>

      <div ref={resultsRef} className="mx-auto max-w-6xl px-4 pt-8 pb-24">
        {filtering ? (
          <>
            <div className="mb-5 flex items-center justify-between gap-4">
              <p className="text-sm text-muted">
                Showing <span className="font-semibold text-fg tabular-nums">{results.length}</span> of {TOOL_COUNT} tools
                {query && (
                  <>
                    {" "}
                    for “<span className="text-fg">{query}</span>”
                  </>
                )}
                {cat !== "all" && <> in {CATEGORIES.find((c) => c.id === cat)?.name}</>}
              </p>
              <button onClick={() => { setQuery(""); setCat("all"); }} className="text-sm text-accent hover:underline">
                Reset
              </button>
            </div>
            {results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border py-20 text-center">
                <p className="font-medium">No tools match “{query}”.</p>
                <p className="mt-1 text-sm text-muted">Try a shorter word like “json”, “hash” or “time”.</p>
              </div>
            ) : view === "cards" || query ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {results.map((t) => (
                  <ToolCard key={t.slug} tool={t} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {results.map((t) => (
                  <ToolRow key={t.slug} tool={t} />
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            {/* Most used */}
            <section data-reveal className="mb-14">
              <SectionHead icon={<Sparkles className="h-4 w-4" />} title="Most used" sub="The tools developers reach for every day." />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {FEATURED.map((t) => (
                  <ToolCard key={t.slug} tool={t} showCategory={false} />
                ))}
              </div>
            </section>

            {/* Spotlight */}
            <section data-reveal className="relative mb-16 overflow-hidden rounded-3xl border border-border bg-[oklch(0.2_0.03_275)] p-6 text-white sm:p-10 dark:bg-[oklch(0.22_0.04_275)]">
              <div className="dot-grid absolute inset-0 opacity-20" />
              <div className="pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-accent/40 blur-[100px]" />
              <div className="relative grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:items-center">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/80">
                    <Lock className="h-3 w-3" /> Private debugging
                  </span>
                  <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">Debug production data without uploading it.</h2>
                  <p className="mt-3 text-[14.5px] leading-relaxed text-white/70">
                    Most log and dump analysers want your files on their servers. These run on your machine, so you can paste real customer data safely.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-4 text-xs text-white/60">
                    <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> No network calls</span>
                    <span className="flex items-center gap-1.5"><WifiOff className="h-3.5 w-3.5 text-emerald-300" /> Works offline</span>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                  {SPOTLIGHT_TOOLS.map((t) => (
                    <Link
                      key={t.slug}
                      href={`/${t.slug}`}
                      className="group rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur transition hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.1]"
                    >
                      <ToolTile tool={t} size="md" />
                      <h3 className="mt-3 font-semibold">{t.name}</h3>
                      <p className="mt-1 text-[13px] leading-relaxed text-white/60">{t.description}</p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-white/80 group-hover:text-white">
                        Open <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </section>

            {/* Full directory */}
            <SectionHead title={`All ${TOOL_COUNT} tools`} sub="Every tool, grouped by category. Hover a name to see what it does." />
            <div className="mt-6 space-y-12">
              {CATEGORIES.map((c) => (
                <section key={c.id} data-reveal id={`cat-${c.id}`} className="scroll-mt-32">
                  <div className="mb-3 flex items-center gap-3">
                    <CategoryTile id={c.id} size="md" />
                    <div className="min-w-0 flex-1">
                      <h3 className="flex items-baseline gap-2 text-[17px] font-semibold tracking-tight">
                        {c.name}
                        <span className="text-xs font-medium text-faint tabular-nums">{BY_CAT[c.id].length}</span>
                      </h3>
                      <p className="truncate text-[13px] text-muted">{c.description}</p>
                    </div>
                    <Link href={`/category/${c.id}`} className="hidden shrink-0 items-center gap-1 text-[13px] font-medium text-accent hover:underline sm:flex">
                      View all <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  {view === "cards" ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {BY_CAT[c.id].map((t) => (
                        <ToolCard key={t.slug} tool={t} showCategory={false} />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 rounded-2xl border border-border bg-surface/60 p-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {BY_CAT[c.id].map((t) => (
                        <ToolRow key={t.slug} tool={t} />
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-medium whitespace-nowrap transition",
        active ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface text-muted hover:border-border-strong hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}

function ViewBtn({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={clsx("grid h-7 w-8 place-items-center rounded-md transition", active ? "bg-surface-3 text-fg" : "text-faint hover:text-fg")}>
      {children}
    </button>
  );
}

function SectionHead({ icon, title, sub }: { icon?: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="mb-5">
      <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
        {icon && <span className="text-accent">{icon}</span>}
        {title}
      </h2>
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
    </div>
  );
}
