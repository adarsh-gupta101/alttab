"use client";

import { Component, lazy, Suspense, useEffect, useMemo, useState, type ComponentType } from "react";
import { IMPLEMENTATIONS, type ToolProps } from "@/tools";
import { CSP_PAGES } from "@/tools/csp-pages";
import { useRecent } from "@/lib/storage";
import { Loader } from "@/components/ui/Loader";

const cache = new Map<string, ComponentType<ToolProps>>();
function getLazy(key: string) {
  if (!cache.has(key)) cache.set(key, lazy(IMPLEMENTATIONS[key]));
  return cache.get(key)!;
}

class Boundary extends Component<{ children: React.ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <div className="rounded-xl border border-bad/30 bg-bad/5 p-6 text-sm">
          <p className="font-semibold text-bad">This tool hit an error.</p>
          <p className="mt-1 font-mono text-xs text-muted">{this.state.error.message}</p>
        </div>
      );
    return this.props.children;
  }
}

export function ToolRunner({ slug, impl, preset }: { slug: string; impl?: string; preset?: ToolProps["preset"] }) {
  const { push } = useRecent();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // A page's Content-Security-Policy is fixed when the document loads. Tools with their own CSP in
    // public/_headers would inherit the stricter policy of whatever page the user navigated from,
    // so load them as a fresh document instead.
    if (CSP_PAGES.has(slug)) {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const trim = (p: string) => p.replace(/\/+$/, "") || "/";
      const loadedAt = nav ? trim(new URL(nav.name).pathname) : trim(location.pathname);
      if (loadedAt !== trim(location.pathname)) {
        location.reload();
        return;
      }
    }
    setMounted(true);
  }, [slug]);
  useEffect(() => push(slug), [slug, push]);

  const Impl = useMemo(() => (impl && IMPLEMENTATIONS[impl] ? getLazy(impl) : null), [impl]);

  // Every registry entry maps to an implementation (scripts/gen-index.mjs fails the build otherwise).
  if (!Impl) return <div className="rounded-xl border border-bad/30 bg-bad/5 p-6 text-sm text-bad">Missing implementation “{impl}” for {slug}.</div>;

  const skeleton = <Loader className="h-[520px] rounded-xl border border-border bg-surface-2/60" />;
  // Tools use randomness, clocks and localStorage, so they render on the client only.
  if (!mounted) return skeleton;

  return (
    <Boundary>
      <Suspense fallback={skeleton}>
        <Impl slug={slug} preset={preset} />
      </Suspense>
    </Boundary>
  );
}
