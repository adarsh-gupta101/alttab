"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { getTool } from "@/lib/registry";
import { ToolTile } from "../ToolTile";

/** Floating 3D tool tiles around the hero, with depth parallax on mouse move. */
const FLOATERS: { slug: string; x: string; y: string; size: "md" | "lg" | "xl"; depth: number; r: number }[] = [
  { slug: "json-formatter", x: "9%", y: "20%", size: "xl", depth: 1, r: -10 },
  { slug: "jwt-decoder", x: "18%", y: "62%", size: "lg", depth: 0.6, r: 8 },
  { slug: "regex-tester", x: "4%", y: "80%", size: "md", depth: 0.35, r: -6 },
  { slug: "sha256-hash-generator", x: "26%", y: "8%", size: "md", depth: 0.4, r: 12 },
  { slug: "unix-timestamp-converter", x: "84%", y: "16%", size: "lg", depth: 0.7, r: 10 },
  { slug: "thread-dump-analyzer", x: "90%", y: "56%", size: "xl", depth: 1, r: -8 },
  { slug: "color-converter", x: "76%", y: "80%", size: "md", depth: 0.45, r: 6 },
  { slug: "uuid-generator", x: "72%", y: "4%", size: "md", depth: 0.3, r: -12 },
  { slug: "docker-run-to-compose", x: "96%", y: "88%", size: "md", depth: 0.3, r: 14 },
];

export function HeroFloaters() {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const items = gsap.utils.toArray<HTMLElement>("[data-float]");
      gsap.fromTo(
        items,
        { scale: 0, opacity: 0, rotate: (i) => FLOATERS[i].r * 3 },
        { scale: 1, opacity: 1, rotate: (i) => FLOATERS[i].r, duration: 1.1, delay: 0.5, stagger: 0.07, ease: "back.out(1.8)" },
      );
      items.forEach((el, i) => {
        const inner = el.firstElementChild as HTMLElement;
        gsap.to(inner, { y: gsap.utils.random(-14, 14), rotateX: gsap.utils.random(-15, 15), rotateY: gsap.utils.random(-20, 20), duration: gsap.utils.random(3, 5), repeat: -1, yoyo: true, ease: "sine.inOut", delay: i * 0.2, transformPerspective: 400 });
      });
      const movers = items.map((el) => ({ x: gsap.quickTo(el, "x", { duration: 0.9, ease: "power3.out" }), y: gsap.quickTo(el, "y", { duration: 0.9, ease: "power3.out" }) }));
      function onMove(e: MouseEvent) {
        const px = e.clientX / window.innerWidth - 0.5;
        const py = e.clientY / window.innerHeight - 0.5;
        movers.forEach((m, i) => {
          m.x(px * 40 * FLOATERS[i].depth);
          m.y(py * 30 * FLOATERS[i].depth);
        });
      }
      window.addEventListener("mousemove", onMove);
      return () => window.removeEventListener("mousemove", onMove);
    },
    { scope: ref },
  );

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 hidden lg:block" aria-hidden>
      {FLOATERS.map((f) => {
        const tool = getTool(f.slug);
        if (!tool) return null;
        return (
          <div key={f.slug} data-float className="absolute opacity-0" style={{ left: f.x, top: f.y, filter: f.depth < 0.5 ? "blur(1px)" : undefined, opacity: 0 }}>
            <div style={{ opacity: 0.35 + f.depth * 0.65 }}>
              <ToolTile tool={tool} size={f.size} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
