"use client";

import { lazy, Suspense, useCallback, useRef, useState } from "react";
import clsx from "clsx";
import { AlertCircle, Check, CheckCircle2, Copy, Download, Upload } from "lucide-react";
import type { EditorProps } from "./Editor";
import { Loader } from "./Loader";

/* ───────────── Editor (lazy) ───────────── */
const LazyEditor = lazy(() => import("./Editor"));
export function CodeEditor(props: EditorProps) {
  return (
    <Suspense fallback={<Loader size="sm" className="bg-surface-2" style={{ minHeight: props.minHeight ?? "320px", height: props.height }} />}>
      <LazyEditor {...props} />
    </Suspense>
  );
}

/* ───────────── Buttons ───────────── */
export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost"; size?: "sm" | "md" }) {
  return (
    <button
      {...rest}
      className={clsx(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-7 px-2.5 text-[12.5px]" : "h-8.5 px-3.5 text-[13px]",
        variant === "primary" && "bg-accent text-accent-fg shadow-sm hover:brightness-110 active:brightness-95",
        variant === "secondary" && "border border-border bg-surface text-fg hover:border-border-strong hover:bg-surface-2",
        variant === "ghost" && "text-muted hover:bg-surface-3 hover:text-fg",
        className,
      )}
    />
  );
}

export function CopyButton({ text, label = "Copy", size = "sm" }: { text: string | (() => string); label?: string; size?: "sm" | "md" }) {
  const [done, setDone] = useState(false);
  async function copy() {
    const v = typeof text === "function" ? text() : text;
    try {
      await navigator.clipboard.writeText(v);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = v;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1400);
  }
  return (
    <Button size={size} variant="ghost" onClick={copy} disabled={!text}>
      {done ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}
      {done ? "Copied" : label}
    </Button>
  );
}

export function downloadBlob(data: Blob | string, filename: string, type = "text/plain") {
  const blob = typeof data === "string" ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function DownloadButton({ data, filename, type, label = "Download" }: { data: string | (() => string | Blob); filename: string; type?: string; label?: string }) {
  return (
    <Button size="sm" variant="ghost" disabled={!data} onClick={() => downloadBlob(typeof data === "function" ? data() : data, filename, type)}>
      <Download className="h-3.5 w-3.5" />
      {label}
    </Button>
  );
}

/* ───────────── Layout ───────────── */
export function Pane({ title, actions, children, className, bodyClassName }: { title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <div className={clsx("flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-card", className)}>
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface-2/60 pr-1.5 pl-3.5">
        <span className="truncate text-[11.5px] font-semibold tracking-wide text-muted uppercase">{title}</span>
        <div className="flex items-center gap-0.5">{actions}</div>
      </div>
      <div className={clsx("min-h-0 flex-1", bodyClassName)}>{children}</div>
    </div>
  );
}

export function TwoPane({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 lg:grid-cols-2">{children}</div>;
}

export function Toolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={clsx("mb-4 flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

export function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={clsx("text-[12px] font-medium text-muted", className)}>{children}</span>;
}

/* ───────────── Inputs ───────────── */
export function Select<T extends string | number>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] | readonly T[]; label?: string; className?: string }) {
  const opts = (options as readonly unknown[]).map((o) => (Array.isArray(o) ? (o as [T, string]) : ([o, String(o)] as [T, string])));
  return (
    <label className={clsx("inline-flex max-w-full items-center gap-2", className)}>
      {label && <Label className="shrink-0">{label}</Label>}
      <select
        value={String(value)}
        onChange={(e) => {
          const found = opts.find(([v]) => String(v) === e.target.value);
          if (found) onChange(found[0]);
        }}
        className="h-8.5 min-w-0 max-w-full rounded-lg border border-border bg-surface px-2.5 text-[13px] outline-none hover:border-border-strong focus:border-accent"
      >
        {opts.map(([v, l]) => (
          <option key={String(v)} value={String(v)}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = "md" }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; size?: "sm" | "md" }) {
  return (
    <div className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-lg border border-border bg-surface-2 p-0.5">
      {options.map(([v, l]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={clsx(
            "shrink-0 rounded-md font-medium whitespace-nowrap transition",
            size === "sm" ? "px-2 py-0.5 text-[12px]" : "px-3 py-1 text-[13px]",
            value === v ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-fg/85 select-none">
      <span className={clsx("relative h-[18px] w-8 rounded-full transition", checked ? "bg-accent" : "bg-surface-3 ring-1 ring-border-strong ring-inset")}>
        <span className={clsx("absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-all", checked ? "left-[16px]" : "left-[2px]")} />
      </span>
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function TextInput({ className, ...rest }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...rest}
      className={clsx("h-8.5 min-w-0 rounded-lg border border-border bg-surface px-3 text-[13px] outline-none placeholder:text-faint hover:border-border-strong focus:border-accent", className)}
    />
  );
}

export function NumberInput({ value, onChange, min, max, step, className, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; className?: string; label?: string }) {
  return (
    <label className="inline-flex items-center gap-2">
      {label && <Label>{label}</Label>}
      <input
        type="number"
        value={Number.isFinite(value) ? value : ""}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        className={clsx("h-8.5 w-20 rounded-lg border border-border bg-surface px-2.5 text-[13px] tabular-nums outline-none focus:border-accent", className)}
      />
    </label>
  );
}

export function TextArea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...rest}
      spellCheck={false}
      className={clsx("block w-full resize-y bg-transparent p-3.5 font-mono text-[13px] leading-relaxed outline-none placeholder:text-faint", className)}
    />
  );
}

/* ───────────── Status ───────────── */
export function Status({ kind, children }: { kind: "ok" | "error" | "info"; children: React.ReactNode }) {
  return (
    <div
      className={clsx(
        "mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[13px]",
        kind === "ok" && "border-ok/30 bg-ok/8 text-ok",
        kind === "error" && "border-bad/30 bg-bad/8 text-bad",
        kind === "info" && "border-border bg-surface-2 text-muted",
      )}
    >
      {kind === "ok" ? <CheckCircle2 className="mt-px h-4 w-4 shrink-0" /> : kind === "error" ? <AlertCircle className="mt-px h-4 w-4 shrink-0" /> : null}
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

/* ───────────── Files ───────────── */
export function useFileDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const props = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      const files = Array.from(e.dataTransfer.files);
      if (files.length) onFiles(files);
    },
  };
  return { over, props };
}

export function FileDrop({ onFiles, accept, multiple, children, className }: { onFiles: (f: File[]) => void; accept?: string; multiple?: boolean; children?: React.ReactNode; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const cb = useCallback(onFiles, [onFiles]);
  const { over, props } = useFileDrop(cb);
  return (
    <div
      {...props}
      onClick={() => input.current?.click()}
      className={clsx(
        "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition",
        over ? "border-accent bg-accent-soft" : "border-border bg-surface hover:border-border-strong hover:bg-surface-2",
        className,
      )}
    >
      <Upload className="h-6 w-6 text-faint" />
      {children ?? (
        <>
          <p className="text-sm font-medium">Drop files here or click to choose</p>
          <p className="text-xs text-muted">Files are processed locally and never uploaded.</p>
        </>
      )}
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const f = Array.from(e.target.files ?? []);
          if (f.length) cb(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB", "TB"];
  let i = -1;
  do {
    n /= 1024;
    i++;
  } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n < 10 ? 2 : 1)} ${u[i]}`;
}

export function utf8Bytes(s: string) {
  return new TextEncoder().encode(s).length;
}
