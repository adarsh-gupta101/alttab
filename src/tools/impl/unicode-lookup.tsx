"use client";

import { useMemo, useState } from "react";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, TextInput } from "@/components/ui/kit";

const CONTROL = ["NUL", "SOH", "STX", "ETX", "EOT", "ENQ", "ACK", "BEL", "BS", "TAB", "LF", "VT", "FF", "CR", "SO", "SI", "DLE", "DC1", "DC2", "DC3", "DC4", "NAK", "SYN", "ETB", "CAN", "EM", "SUB", "ESC", "FS", "GS", "RS", "US"];
const CATEGORIES: [RegExp, string][] = [[/\p{Lu}/u, "Uppercase letter"], [/\p{Ll}/u, "Lowercase letter"], [/\p{L}/u, "Letter"], [/\p{Nd}/u, "Decimal digit"], [/\p{N}/u, "Number"], [/\p{Extended_Pictographic}/u, "Emoji / pictograph"], [/\p{P}/u, "Punctuation"], [/\p{Sm}/u, "Math symbol"], [/\p{Sc}/u, "Currency symbol"], [/\p{S}/u, "Symbol"], [/\p{Zs}/u, "Space separator"], [/\p{Cc}/u, "Control character"], [/\p{Cf}/u, "Format character (invisible)"], [/\p{M}/u, "Combining mark"]];
const SCRIPTS = ["Latin", "Greek", "Cyrillic", "Arabic", "Hebrew", "Devanagari", "Bengali", "Tamil", "Thai", "Han", "Hiragana", "Katakana", "Hangul"];

function info(ch: string) {
  const cp = ch.codePointAt(0)!;
  const bytes = Array.from(new TextEncoder().encode(ch));
  const utf16 = Array.from({ length: ch.length }, (_, i) => ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0"));
  const cat = CATEGORIES.find(([re]) => re.test(ch))?.[1] ?? "Other";
  const script = SCRIPTS.find((s) => new RegExp(`\\p{Script=${s}}`, "u").test(ch)) ?? "Common";
  return {
    ch,
    cp,
    name: cp < 32 ? CONTROL[cp] : cp === 127 ? "DEL" : cp === 32 ? "SPACE" : "",
    cat,
    script,
    rows: [
      ["Code point", `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`],
      ["Decimal", String(cp)],
      ["UTF-8 bytes", bytes.map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ")],
      ["UTF-16", utf16.join(" ")],
      ["HTML", `&#${cp}; &#x${cp.toString(16).toUpperCase()};`],
      ["CSS", `\\${cp.toString(16).toUpperCase()}`],
      ["JavaScript", cp > 0xffff ? `\\u{${cp.toString(16).toUpperCase()}}` : `\\u${cp.toString(16).toUpperCase().padStart(4, "0")}`],
      ["Java / JSON", utf16.map((u) => `\\u${u}`).join("")],
      ["Python", cp > 0xffff ? `\\U${cp.toString(16).padStart(8, "0")}` : `\\u${cp.toString(16).padStart(4, "0")}`],
      ["URL-encoded", encodeURIComponent(ch)],
    ] as [string, string][],
  };
}

export default function UnicodeLookup() {
  const [text, setText] = usePref("uni:text", "A é € 日 🚀 ​");
  const [search, setSearch] = useState("");
  const [sel, setSel] = useState(0);
  const chars = useMemo(() => {
    const s = search.trim();
    const m = s.match(/^(?:U\+|0x|\\u\{?|&#x)?([0-9a-f]{2,6})\}?;?$/i) ?? s.match(/^&#(\d+);?$/);
    if (m) {
      const cp = s.startsWith("&#") && !s.startsWith("&#x") ? parseInt(m[1], 10) : parseInt(m[1], 16);
      if (cp <= 0x10ffff) return [String.fromCodePoint(cp)];
    }
    return Array.from(text);
  }, [text, search]);
  const cur = chars[Math.min(sel, chars.length - 1)];
  const d = cur ? info(cur) : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextInput value={text} onChange={(e) => { setText(e.target.value); setSearch(""); setSel(0); }} placeholder="Type or paste text" className="!h-11 text-base" />
        <TextInput value={search} onChange={(e) => { setSearch(e.target.value); setSel(0); }} placeholder="…or look up a code: U+1F680, 0x41, &#9731;" className="!h-11 font-mono" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {chars.slice(0, 300).map((c, i) => (
          <button key={i} onClick={() => setSel(i)} className={`grid h-12 min-w-12 place-items-center rounded-lg border px-1.5 text-xl transition ${i === sel ? "border-accent bg-accent-soft" : "border-border bg-surface hover:border-border-strong"}`} title={`U+${c.codePointAt(0)!.toString(16).toUpperCase()}`}>
            {/\p{C}|\p{Z}/u.test(c) ? <span className="font-mono text-[10px] text-faint">{info(c).name || `U+${c.codePointAt(0)!.toString(16).toUpperCase()}`}</span> : c}
          </button>
        ))}
      </div>
      {d && (
        <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
          <div className="grid place-items-center rounded-2xl border border-border bg-surface p-6 shadow-card">
            <span className="text-7xl">{/\p{C}|\p{Z}/u.test(d.ch) ? "·" : d.ch}</span>
            <span className="mt-3 font-mono text-sm text-muted">{d.rows[0][1]}</span>
            <span className="mt-1 text-center text-xs text-faint">{d.name || d.cat} · {d.script}</span>
          </div>
          <Pane title="Representations">
            <table className="w-full text-[13px]">
              <tbody>
                {d.rows.map(([k, v]) => (
                  <tr key={k} className="group border-b border-border last:border-0">
                    <td className="w-36 px-3.5 py-2 text-muted">{k}</td>
                    <td className="px-3.5 py-2 font-mono text-[12.5px] break-all">{v}</td>
                    <td className="w-10"><CopyButton text={v} label="" /></td>
                  </tr>
                ))}
                <tr><td className="px-3.5 py-2 text-muted">Category</td><td className="px-3.5 py-2" colSpan={2}>{d.cat}</td></tr>
              </tbody>
            </table>
          </Pane>
        </div>
      )}
      <Pane title="ASCII table">
        <div className="grid grid-cols-4 gap-px bg-border font-mono text-[12px] sm:grid-cols-8">
          {Array.from({ length: 128 }, (_, i) => (
            <button key={i} onClick={() => { setSearch(`U+${i.toString(16).padStart(4, "0")}`); setSel(0); }} className="flex justify-between bg-surface px-2 py-1 hover:bg-surface-2">
              <span className="text-faint">{i}</span>
              <span className="text-faint">{i.toString(16).toUpperCase().padStart(2, "0")}</span>
              <span className="font-semibold">{i < 32 ? CONTROL[i] : i === 127 ? "DEL" : i === 32 ? "SP" : String.fromCharCode(i)}</span>
            </button>
          ))}
        </div>
      </Pane>
    </div>
  );
}
