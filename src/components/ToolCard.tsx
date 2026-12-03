"use client";

import Link from "next/link";
import { useRef } from "react";
import gsap from "gsap";
import { Globe } from "lucide-react";
import { CATEGORY_MAP, type ToolDef } from "@/lib/registry";
import { ToolTile } from "./ToolTile";

/** Rich card with a 3D tilt on hover (GSAP quickTo). */
export function ToolCard({ tool, showCategory = true }: { tool: ToolDef; showCategory?: boolean }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const tileRef = useRef<HTMLSpanElement>(null);

  function onMove(e: React.MouseEvent) {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    gsap.to(el, { rotateY: px * 7, rotateX: -py * 7, duration: 0.4, ease: "power2.out", transformPerspective: 700 });
    gsap.to(tileRef.current, { x: px * 6, y: py * 6, rotateY: px * 18, rotateX: -py * 18, duration: 0.4, ease: "power2.out", transformPerspective: 300 });
  }
  function onLeave() {
    gsap.to([ref.current, tileRef.current], { rotateX: 0, rotateY: 0, x: 0, y: 0, duration: 0.6, ease: "elastic.out(1, 0.5)" });
  }

  return (
    <Link
      ref={ref}
      href={`/${tool.slug}`}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      data-card
      className="group relative flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-accent/50"
    >
      <div className="flex items-start justify-between">
        <span ref={tileRef} className="inline-block">
          <ToolTile tool={tool} size="md" />
        </span>
        {tool.network && (
          <span title="Talks to the network" className="text-faint">
            <Globe className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div>
        <h3 className="text-[14.5px] leading-snug font-semibold">{tool.name}</h3>
        <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">{tool.description}</p>
      </div>
      {showCategory && <span className="mt-auto text-[11px] font-medium text-faint">{CATEGORY_MAP[tool.category].short}</span>}
    </Link>
  );
}

/** Compact directory row. */
export function ToolRow({ tool }: { tool: ToolDef }) {
  return (
    <Link
      href={`/${tool.slug}`}
      title={tool.description}
      data-row
      className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] text-fg/85 transition-colors hover:bg-surface-3 hover:text-fg"
    >
      <ToolTile tool={tool} size="xs" className="transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
      <span className="truncate">{tool.name}</span>
      {tool.network && <Globe className="h-3 w-3 shrink-0 text-faint" />}
    </Link>
  );
}
