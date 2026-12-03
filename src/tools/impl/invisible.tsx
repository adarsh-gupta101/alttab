"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Status, TextArea, Toggle } from "@/components/ui/kit";

const SPECIAL: Record<number, [string, string, "invisible" | "lookalike" | "space"]> = {
  0x200b: ["ZWSP", "Zero-width space", "invisible"], 0x200c: ["ZWNJ", "Zero-width non-joiner", "invisible"], 0x200d: ["ZWJ", "Zero-width joiner", "invisible"], 0x2060: ["WJ", "Word joiner", "invisible"],
  0xfeff: ["BOM", "Byte-order mark / ZWNBSP", "invisible"], 0x00ad: ["SHY", "Soft hyphen", "invisible"], 0x200e: ["LRM", "Left-to-right mark", "invisible"], 0x200f: ["RLM", "Right-to-left mark", "invisible"],
  0x202a: ["LRE", "Left-to-right embedding", "invisible"], 0x202b: ["RLE", "Right-to-left embedding", "invisible"], 0x202c: ["PDF", "Pop directional formatting", "invisible"], 0x202d: ["LRO", "Left-to-right override", "invisible"], 0x202e: ["RLO", "Right-to-left override (Trojan Source!)", "invisible"],
  0x2066: ["LRI", "Left-to-right isolate", "invisible"], 0x2067: ["RLI", "Right-to-left isolate", "invisible"], 0x2068: ["FSI", "First strong isolate", "invisible"], 0x2069: ["PDI", "Pop directional isolate", "invisible"], 0x180e: ["MVS", "Mongolian vowel separator", "invisible"],
  0x00a0: ["NBSP", "No-break space", "space"], 0x2007: ["FSP", "Figure space", "space"], 0x202f: ["NNBSP", "Narrow no-break space", "space"], 0x2002: ["ENSP", "En space", "space"], 0x2003: ["EMSP", "Em space", "space"], 0x2009: ["THSP", "Thin space", "space"], 0x200a: ["HSP", "Hair space", "space"], 0x3000: ["IDSP", "Ideographic space", "space"], 0x0009: ["TAB", "Tab", "space"],
  0x2018: ["‘", "Left single smart quote", "lookalike"], 0x2019: ["’", "Right single smart quote", "lookalike"], 0x201c: ["“", "Left double smart quote", "lookalike"], 0x201d: ["”", "Right double smart quote", "lookalike"], 0x2013: ["–", "En dash", "lookalike"], 0x2014: ["—", "Em dash", "lookalike"], 0x2212: ["−", "Minus sign", "lookalike"], 0x2026: ["…", "Ellipsis", "lookalike"], 0xff02: ["＂", "Fullwidth quote", "lookalike"],
  0x0430: ["а", "Cyrillic a (looks like Latin a)", "lookalike"], 0x0435: ["е", "Cyrillic e", "lookalike"], 0x043e: ["о", "Cyrillic o", "lookalike"], 0x0440: ["р", "Cyrillic r (looks like p)", "lookalike"], 0x0441: ["с", "Cyrillic s (looks like c)", "lookalike"], 0x0445: ["х", "Cyrillic h (looks like x)", "lookalike"], 0x0391: ["Α", "Greek Alpha", "lookalike"], 0x039f: ["Ο", "Greek Omicron", "lookalike"],
};
const ASCII_FIX: Record<number, string> = { 0x2018: "'", 0x2019: "'", 0x201c: '"', 0x201d: '"', 0x2013: "-", 0x2014: "--", 0x2212: "-", 0x2026: "...", 0x00a0: " ", 0x2007: " ", 0x202f: " ", 0x2002: " ", 0x2003: " ", 0x2009: " ", 0x200a: " ", 0x3000: " ", 0xff02: '"', 0x0430: "a", 0x0435: "e", 0x043e: "o", 0x0440: "p", 0x0441: "c", 0x0445: "x", 0x0391: "A", 0x039f: "O" };

export default function Invisible() {
  const [text, setText] = usePref("inv:text", "const price = 100;​ // “sale” price\nif (user === admin) {‮ } ⁦\n﻿Hello wоrld — pаypal.com");
  const [fixQuotes, setFixQuotes] = useState(true);
  const [fixSpaces, setFixSpaces] = useState(true);
  const [fixHomoglyphs, setFixHomoglyphs] = useState(false);
  const d = useDeferredValue(text);

  const found = useMemo(() => {
    const list: { cp: number; idx: number; line: number }[] = [];
    let line = 1;
    let i = 0;
    for (const ch of d) {
      const cp = ch.codePointAt(0)!;
      if (ch === "\n") line++;
      else if (SPECIAL[cp] && cp !== 9) list.push({ cp, idx: i, line });
      else if (/\p{Cf}|\p{Co}/u.test(ch) && !SPECIAL[cp]) list.push({ cp, idx: i, line });
      i += ch.length;
    }
    return list;
  }, [d]);

  const cleaned = useMemo(() => {
    let out = "";
    for (const ch of d) {
      const cp = ch.codePointAt(0)!;
      const info = SPECIAL[cp];
      if (cp === 9 || cp === 10 || cp === 13) out += ch;
      else if (!info && /\p{Cf}/u.test(ch)) continue;
      else if (info?.[2] === "invisible") continue;
      else if (info?.[2] === "space") out += fixSpaces ? (ASCII_FIX[cp] ?? ch) : ch;
      else if (info?.[2] === "lookalike") {
        const isQuoteish = cp < 0x400 || cp > 0x2000;
        out += (isQuoteish ? fixQuotes : fixHomoglyphs) ? (ASCII_FIX[cp] ?? ch) : ch;
      } else out += ch;
    }
    return out;
  }, [d, fixQuotes, fixSpaces, fixHomoglyphs]);

  const counts = found.reduce<Record<string, number>>((a, f) => {
    const k = SPECIAL[f.cp]?.[1] ?? `U+${f.cp.toString(16).toUpperCase()} (format char)`;
    a[k] = (a[k] ?? 0) + 1;
    return a;
  }, {});

  const highlighted = useMemo(() => {
    const parts: React.ReactNode[] = [];
    let k = 0;
    for (const ch of d) {
      const cp = ch.codePointAt(0)!;
      const info = SPECIAL[cp];
      if (cp === 10) parts.push("\n");
      else if ((info && cp !== 9) || /\p{Cf}/u.test(ch)) {
        const kind = info?.[2] ?? "invisible";
        parts.push(
          <mark key={k++} title={`${info?.[1] ?? "Format character"} U+${cp.toString(16).toUpperCase().padStart(4, "0")}`} className={kind === "invisible" ? "rounded bg-bad/25 px-0.5 text-[10px] text-bad" : kind === "space" ? "rounded bg-warn/30 px-0.5 text-[10px]" : "rounded bg-[oklch(0.8_0.12_290/0.4)] text-fg"}>
            {kind === "lookalike" ? ch : info?.[0] ?? `U+${cp.toString(16)}`}
          </mark>,
        );
      } else parts.push(ch);
    }
    return parts;
  }, [d]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Paste text"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={10} /></Pane>
        <Pane title="Highlighted"><pre className="max-h-[260px] overflow-auto p-3.5 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">{highlighted}</pre></Pane>
      </div>
      {found.length === 0 ? (
        <Status kind="ok">No invisible, unusual-space or look-alike characters found.</Status>
      ) : (
        <Status kind="error">
          {found.length} suspicious character{found.length > 1 ? "s" : ""}: {Object.entries(counts).map(([k, n]) => `${k} ×${n}`).join(" · ")}
          {found.some((f) => [0x202e, 0x202d, 0x2066, 0x2067, 0x2068].includes(f.cp)) && <b> · Bidirectional overrides can hide malicious code (CVE-2021-42574).</b>}
        </Status>
      )}
      <Pane
        title="Cleaned text"
        actions={
          <>
            <Toggle checked={fixQuotes} onChange={setFixQuotes} label="Smart quotes & dashes → ASCII" />
            <Toggle checked={fixSpaces} onChange={setFixSpaces} label="Odd spaces → space" />
            <Toggle checked={fixHomoglyphs} onChange={setFixHomoglyphs} label="Cyrillic/Greek look-alikes → Latin" />
            <CopyButton text={cleaned} />
          </>
        }
      >
        <pre className="max-h-60 overflow-auto p-3.5 font-mono text-[13px] whitespace-pre-wrap">{cleaned}</pre>
      </Pane>
    </div>
  );
}
