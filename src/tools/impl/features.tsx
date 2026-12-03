"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Check, X } from "lucide-react";
import { CopyButton } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
const w = () => window as any;
const n = () => navigator as any;
const css = (p: string) => typeof CSS !== "undefined" && CSS.supports(p);

const CHECKS: [string, string, () => boolean | Promise<boolean>][] = [
  ["JavaScript", "ES2022 class fields & top-level await", () => { try { new Function("class A { #x = 1; static s = 2 }"); return true; } catch { return false; } }],
  ["JavaScript", "Array.prototype.findLast / at()", () => "findLast" in Array.prototype && "at" in Array.prototype],
  ["JavaScript", "structuredClone", () => "structuredClone" in w()],
  ["JavaScript", "Intl.Segmenter", () => "Segmenter" in Intl],
  ["JavaScript", "Temporal API", () => "Temporal" in w()],
  ["JavaScript", "Iterator helpers", () => typeof (w().Iterator?.prototype?.map) === "function"],
  ["JavaScript", "Set methods (union, intersection)", () => "union" in Set.prototype],
  ["JavaScript", "Promise.withResolvers", () => "withResolvers" in Promise],
  ["Storage", "localStorage", () => { try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); return true; } catch { return false; } }],
  ["Storage", "IndexedDB", () => "indexedDB" in w()],
  ["Storage", "Origin Private File System", () => !!n().storage?.getDirectory],
  ["Storage", "File System Access (showOpenFilePicker)", () => "showOpenFilePicker" in w()],
  ["Storage", "Storage persistence API", () => !!n().storage?.persist],
  ["Network", "fetch streaming bodies", () => "ReadableStream" in w() && "body" in Response.prototype],
  ["Network", "WebSocket", () => "WebSocket" in w()],
  ["Network", "WebTransport", () => "WebTransport" in w()],
  ["Network", "Service Workers", () => "serviceWorker" in navigator],
  ["Network", "Background Sync", () => "SyncManager" in w()],
  ["Network", "Compression Streams (gzip)", () => "CompressionStream" in w()],
  ["Graphics", "WebGL 2", () => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } }],
  ["Graphics", "WebGPU", () => "gpu" in navigator],
  ["Graphics", "OffscreenCanvas", () => "OffscreenCanvas" in w()],
  ["Graphics", "AVIF image decoding", () => new Promise((r) => { const i = new Image(); i.onload = () => r(true); i.onerror = () => r(false); i.src = "data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A="; })],
  ["Graphics", "WebP encoding (canvas)", () => document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp")],
  ["Graphics", "View Transitions API", () => "startViewTransition" in document],
  ["CSS", "Container queries", () => css("container-type: inline-size")],
  ["CSS", ":has() selector", () => css("selector(:has(*))")],
  ["CSS", "Nesting", () => css("selector(&)")],
  ["CSS", "Subgrid", () => css("grid-template-columns: subgrid")],
  ["CSS", "oklch() colours", () => css("color: oklch(0.6 0.2 270)")],
  ["CSS", "color-mix()", () => css("color: color-mix(in oklch, red, blue)")],
  ["CSS", "Anchor positioning", () => css("anchor-name: --a")],
  ["CSS", "Scroll-driven animations", () => css("animation-timeline: scroll()")],
  ["CSS", "@starting-style / transition-behavior", () => css("transition-behavior: allow-discrete")],
  ["CSS", "text-wrap: balance", () => css("text-wrap: balance")],
  ["CSS", "backdrop-filter", () => css("backdrop-filter: blur(2px)") || css("-webkit-backdrop-filter: blur(2px)")],
  ["Media & devices", "getUserMedia (camera/mic)", () => !!navigator.mediaDevices?.getUserMedia],
  ["Media & devices", "Screen capture", () => !!(navigator.mediaDevices as any)?.getDisplayMedia],
  ["Media & devices", "Web Bluetooth", () => "bluetooth" in navigator],
  ["Media & devices", "WebUSB", () => "usb" in navigator],
  ["Media & devices", "Web Serial", () => "serial" in navigator],
  ["Media & devices", "Gamepad API", () => "getGamepads" in navigator],
  ["Media & devices", "Web Speech (synthesis)", () => "speechSynthesis" in w()],
  ["Media & devices", "WebCodecs", () => "VideoEncoder" in w()],
  ["Platform", "WebAssembly", () => typeof WebAssembly === "object"],
  ["Platform", "WebAssembly SIMD", () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } }],
  ["Platform", "SharedArrayBuffer (cross-origin isolated)", () => w().crossOriginIsolated === true],
  ["Platform", "Web Workers", () => "Worker" in w()],
  ["Platform", "Clipboard read/write", () => !!navigator.clipboard?.writeText],
  ["Platform", "Web Share", () => "share" in navigator],
  ["Platform", "Notifications", () => "Notification" in w()],
  ["Platform", "Web Crypto (subtle)", () => !!crypto.subtle],
  ["Platform", "EyeDropper", () => "EyeDropper" in w()],
  ["Platform", "Popover API", () => "popover" in HTMLElement.prototype],
  ["Platform", "<dialog>", () => "showModal" in HTMLDialogElement.prototype],
];

export default function Features() {
  const [res, setRes] = useState<Record<string, boolean>>({});
  const [info, setInfo] = useState<[string, string][]>([]);
  useEffect(() => {
    (async () => {
      const out: Record<string, boolean> = {};
      for (const [, name, fn] of CHECKS) {
        try { out[name] = !!(await fn()); } catch { out[name] = false; }
      }
      setRes(out);
      setInfo([
        ["User agent", navigator.userAgent], ["Platform", (n().userAgentData?.platform ?? navigator.platform) || "-"], ["Language", navigator.languages.join(", ")], ["Screen", `${screen.width}×${screen.height} @ ${devicePixelRatio}x`],
        ["Viewport", `${innerWidth}×${innerHeight}`], ["CPU threads", String(navigator.hardwareConcurrency ?? "-")], ["Device memory", n().deviceMemory ? `${n().deviceMemory} GB (approx.)` : "-"], ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone],
        ["Colour scheme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"], ["Reduced motion", matchMedia("(prefers-reduced-motion: reduce)").matches ? "yes" : "no"], ["Touch points", String(navigator.maxTouchPoints)], ["Online", String(navigator.onLine)],
        ["Connection", n().connection ? `${n().connection.effectiveType}, ~${n().connection.downlink} Mbps` : "-"], ["Cookies enabled", String(navigator.cookieEnabled)],
      ]);
    })();
  }, []);
  const groups = Array.from(new Set(CHECKS.map((c) => c[0])));
  const supported = Object.values(res).filter(Boolean).length;
  const report = [...info.map(([k, v]) => `${k}: ${v}`), "", ...CHECKS.map(([g, nme]) => `${res[nme] ? "✓" : "✗"} [${g}] ${nme}`)].join("\n");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
        <div className="font-mono text-3xl font-bold text-accent">{supported}<span className="text-base text-faint">/{CHECKS.length}</span></div>
        <div className="text-sm text-muted">features supported by this browser</div>
        <div className="ml-auto"><CopyButton text={report} label="Copy report" /></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g} className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="border-b border-border bg-surface-2 px-3.5 py-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase">{g}</div>
              <div className="grid sm:grid-cols-2">
                {CHECKS.filter((c) => c[0] === g).map(([, nme]) => (
                  <div key={nme} className="flex items-center gap-2 border-b border-border px-3.5 py-1.5 text-[13px] sm:odd:border-r">
                    {nme in res ? (res[nme] ? <Check className="h-4 w-4 shrink-0 text-ok" /> : <X className="h-4 w-4 shrink-0 text-bad" />) : <span className="h-4 w-4 animate-pulse rounded bg-surface-3" />}
                    <span className={clsx(!res[nme] && nme in res && "text-muted")}>{nme}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-xl border border-border bg-surface lg:sticky lg:top-20 lg:self-start">
          <div className="border-b border-border bg-surface-2 px-3.5 py-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase">This device</div>
          <table className="w-full text-[12.5px]"><tbody>{info.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-32 px-3.5 py-1.5 text-muted">{k}</td><td className="px-3.5 py-1.5 break-all">{v}</td></tr>)}</tbody></table>
        </div>
      </div>
    </div>
  );
}
