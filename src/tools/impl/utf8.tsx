"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { Pane, Segmented, Status, TextArea } from "@/components/ui/kit";

const COLORS = ["bg-[oklch(0.85_0.08_260/0.5)]", "bg-[oklch(0.85_0.09_150/0.5)]", "bg-[oklch(0.88_0.09_80/0.55)]", "bg-[oklch(0.85_0.09_20/0.5)]"];

export default function Utf8() {
  const [text, setText] = usePref("utf8:text", "Hi café ✓ 日本 🚀 👩‍💻");
  const [mode, setMode] = useState<"text" | "bytes">("text");
  const [hexIn, setHexIn] = useState("48 69 20 63 61 66 c3 a9 20 e2 9c 93 20 ff fe");

  const chars = useMemo(() => {
    const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment) : Array.from(text);
    return seg.map((g) => ({ g, cps: Array.from(g).map((c) => ({ c, cp: c.codePointAt(0)!, bytes: Array.from(new TextEncoder().encode(c)) })) }));
  }, [text]);
  const totalBytes = new TextEncoder().encode(text).length;

  const decoded = useMemo(() => {
    const h = hexIn.replace(/0x|\\x/gi, "").replace(/[^0-9a-f]/gi, "");
    const bytes = (h.match(/../g) ?? []).map((x) => parseInt(x, 16));
    const out: { bytes: number[]; ch: string; ok: boolean }[] = [];
    for (let i = 0; i < bytes.length; ) {
      const b = bytes[i];
      const len = b < 0x80 ? 1 : b >> 5 === 6 ? 2 : b >> 4 === 14 ? 3 : b >> 3 === 30 ? 4 : 0;
      const seq = bytes.slice(i, i + Math.max(1, len));
      const valid = len > 0 && seq.length === len && seq.slice(1).every((x) => x >> 6 === 2);
      if (valid) {
        try {
          out.push({ bytes: seq, ch: new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(seq)), ok: true });
          i += len;
          continue;
        } catch {}
      }
      out.push({ bytes: [b], ch: "�", ok: false });
      i++;
    }
    return out;
  }, [hexIn]);

  return (
    <div className="space-y-4">
      <Segmented value={mode} onChange={setMode} options={[["text", "Text → bytes"], ["bytes", "Bytes → text"]]} />
      {mode === "text" ? (
        <>
          <Pane title="Text">
            <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="font-sans !text-base" />
          </Pane>
          <div className="flex flex-wrap gap-4 text-sm text-muted">
            <span><b className="text-fg">{chars.length}</b> grapheme{chars.length === 1 ? "" : "s"} (what you see)</span>
            <span><b className="text-fg">{Array.from(text).length}</b> code points</span>
            <span><b className="text-fg">{text.length}</b> UTF-16 units (JS .length)</span>
            <span><b className="text-fg">{totalBytes}</b> UTF-8 bytes</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {chars.map((g, i) => (
              <div key={i} className="rounded-xl border border-border bg-surface p-2 shadow-card">
                <div className="text-center text-2xl">{/^\s$/.test(g.g) ? "␠" : g.g}</div>
                <div className="mt-1.5 flex flex-col gap-1">
                  {g.cps.map((cp, j) => (
                    <div key={j} className="text-center">
                      <div className="font-mono text-[10.5px] text-muted">U+{cp.cp.toString(16).toUpperCase().padStart(4, "0")}</div>
                      <div className="mt-0.5 flex justify-center gap-0.5">
                        {cp.bytes.map((b, k) => (
                          <span key={k} className={clsx("rounded px-1 font-mono text-[11px]", COLORS[cp.bytes.length - 1])} title={b.toString(2).padStart(8, "0")}>
                            {b.toString(16).toUpperCase().padStart(2, "0")}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-muted">
            {["1 byte (ASCII)", "2 bytes", "3 bytes", "4 bytes (emoji, rare CJK)"].map((l, i) => (
              <span key={l} className="flex items-center gap-1.5"><span className={clsx("h-3 w-3 rounded", COLORS[i])} />{l}</span>
            ))}
          </div>
        </>
      ) : (
        <>
          <Pane title="Hex bytes">
            <TextArea value={hexIn} onChange={(e) => setHexIn(e.target.value)} rows={4} />
          </Pane>
          {decoded.some((d) => !d.ok) && <Status kind="error">{decoded.filter((d) => !d.ok).length} invalid byte(s) shown as �. The data is not valid UTF-8 (maybe Latin-1 / Windows-1252?).</Status>}
          <div className="flex flex-wrap gap-2">
            {decoded.map((d, i) => (
              <div key={i} className={clsx("rounded-lg border p-2 text-center", d.ok ? "border-border bg-surface" : "border-bad/40 bg-bad/8")}>
                <div className="text-xl">{d.ch === " " ? "␠" : d.ch}</div>
                <div className="font-mono text-[10.5px] text-muted">{d.bytes.map((b) => b.toString(16).padStart(2, "0")).join(" ")}</div>
              </div>
            ))}
          </div>
          <Pane title="As Latin-1 (if the bytes were mis-decoded)">
            <p className="p-3 font-mono text-[13px]">{new TextDecoder("latin1").decode(new Uint8Array(decoded.flatMap((d) => d.bytes)))}</p>
          </Pane>
        </>
      )}
    </div>
  );
}
