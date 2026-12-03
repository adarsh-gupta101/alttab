"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { NumberInput, Segmented, Select, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

type Kind = "html" | "hex" | "binary" | "unicode" | "base32" | "base58" | "ascii85" | "morse" | "rot13" | "caesar" | "qp" | "punycode" | "json" | "java" | "js" | "sql" | "csv" | "xml";

const enc = new TextEncoder();
const dec = new TextDecoder();

/* ───── codecs ───── */
const NAMED: Record<string, string> = { "&": "amp", "<": "lt", ">": "gt", '"': "quot", "'": "#39", "©": "copy", "®": "reg", "™": "trade", " ": "nbsp", "€": "euro", "£": "pound", "¥": "yen", "§": "sect", "°": "deg", "±": "plusmn", "×": "times", "÷": "divide", "…": "hellip", "—": "mdash", "–": "ndash", "“": "ldquo", "”": "rdquo", "‘": "lsquo", "’": "rsquo", "•": "bull", "→": "rarr", "←": "larr" };
function htmlEncode(s: string, all: boolean) {
  return s.replace(all ? /[^\x20-\x7e\n\t]|[&<>"']/g : /[&<>"']/g, (c) => (NAMED[c] ? `&${NAMED[c]};` : `&#${c.codePointAt(0)};`));
}
function htmlDecode(s: string) {
  const t = document.createElement("textarea");
  t.innerHTML = s;
  return t.value;
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Encode(b: Uint8Array) {
  let bits = 0, val = 0, out = "";
  for (const x of b) {
    val = (val << 8) | x;
    bits += 8;
    while (bits >= 5) {
      out += B32[(val >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out + "=".repeat((8 - (out.length % 8)) % 8);
}
function base32Decode(s: string) {
  const clean = s.toUpperCase().replace(/[=\s]/g, "");
  let bits = 0, val = 0;
  const out: number[] = [];
  for (const c of clean) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error(`“${c}” is not a Base32 character.`);
    val = (val << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58Encode(b: Uint8Array) {
  let n = 0n;
  for (const x of b) n = n * 256n + BigInt(x);
  let out = "";
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const x of b) {
    if (x !== 0) break;
    out = "1" + out;
  }
  return out;
}
function base58Decode(s: string) {
  let n = 0n;
  for (const c of s.trim()) {
    const i = B58.indexOf(c);
    if (i < 0) throw new Error(`“${c}” is not a Base58 character.`);
    n = n * 58n + BigInt(i);
  }
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n % 256n));
    n /= 256n;
  }
  for (const c of s.trim()) {
    if (c !== "1") break;
    bytes.unshift(0);
  }
  return new Uint8Array(bytes);
}

function a85Encode(b: Uint8Array) {
  let out = "";
  for (let i = 0; i < b.length; i += 4) {
    const chunk = [b[i], b[i + 1] ?? 0, b[i + 2] ?? 0, b[i + 3] ?? 0];
    let n = ((chunk[0] << 24) | (chunk[1] << 16) | (chunk[2] << 8) | chunk[3]) >>> 0;
    const pad = Math.max(0, i + 4 - b.length);
    if (n === 0 && !pad) {
      out += "z";
      continue;
    }
    const c: string[] = [];
    for (let k = 0; k < 5; k++) {
      c.unshift(String.fromCharCode((n % 85) + 33));
      n = Math.floor(n / 85);
    }
    out += c.slice(0, 5 - pad).join("");
  }
  return `<~${out}~>`;
}
function a85Decode(s: string) {
  const clean = s.replace(/^<~|~>$/g, "").replace(/\s/g, "").replace(/z/g, "!!!!!");
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 5) {
    const chunk = clean.slice(i, i + 5);
    const pad = 5 - chunk.length;
    let n = 0;
    for (const c of chunk.padEnd(5, "u")) {
      const v = c.charCodeAt(0) - 33;
      if (v < 0 || v > 84) throw new Error(`“${c}” is not an Ascii85 character.`);
      n = n * 85 + v;
    }
    const bytes = [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    out.push(...bytes.slice(0, 4 - pad));
  }
  return new Uint8Array(out);
}

const MORSE: Record<string, string> = { A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..", "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.", ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--", "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...", ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", _: "..--.-", '"': ".-..-.", $: "...-..-", "@": ".--.-." };
const UNMORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

const shift = (s: string, n: number) => s.replace(/[a-z]/gi, (c) => {
  const b = c <= "Z" ? 65 : 97;
  return String.fromCharCode(((((c.charCodeAt(0) - b + n) % 26) + 26) % 26) + b);
});

function qpEncode(s: string) {
  const bytes = enc.encode(s);
  let line = "";
  const lines: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 10) {
      lines.push(line.replace(/[ \t]$/, (m) => `=${m.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`));
      line = "";
      continue;
    }
    const t = (b >= 33 && b <= 126 && b !== 61) || b === 32 || b === 9 ? String.fromCharCode(b) : `=${b.toString(16).toUpperCase().padStart(2, "0")}`;
    if (line.length + t.length > 75) {
      lines.push(line + "=");
      line = "";
    }
    line += t;
  }
  lines.push(line);
  return lines.join("\r\n");
}
function qpDecode(s: string) {
  const soft = s.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < soft.length; i++) {
    if (soft[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(soft.slice(i + 1, i + 3))) {
      bytes.push(parseInt(soft.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(...enc.encode(soft[i]));
  }
  return dec.decode(new Uint8Array(bytes));
}

function strEscape(s: string, lang: "json" | "java" | "js", ascii: boolean) {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    const map: Record<string, string> = { "\\": "\\\\", '"': '\\"', "\n": "\\n", "\r": "\\r", "\t": "\\t", "\b": "\\b", "\f": "\\f" };
    if (lang === "js") map["'"] = "\\'";
    if (map[ch]) out += map[ch];
    else if (c < 0x20 || (ascii && c > 0x7e)) {
      if (c > 0xffff) {
        const hi = Math.floor((c - 0x10000) / 0x400) + 0xd800;
        const lo = ((c - 0x10000) % 0x400) + 0xdc00;
        out += lang === "js" ? `\\u{${c.toString(16)}}` : `\\u${hi.toString(16)}\\u${lo.toString(16)}`;
      } else out += `\\u${c.toString(16).padStart(4, "0")}`;
    } else out += ch;
  }
  return out;
}
function strUnescape(s: string) {
  return s.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[0-7]{1,3}|.)/g, (_, e: string) => {
    if (e[0] === "u") return String.fromCodePoint(parseInt(e.replace(/[u{}]/g, ""), 16));
    if (e[0] === "x") return String.fromCharCode(parseInt(e.slice(1), 16));
    if (/^[0-7]+$/.test(e)) return String.fromCharCode(parseInt(e, 8));
    return ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0" } as Record<string, string>)[e] ?? e;
  });
}

interface Opts {
  dir: "encode" | "decode";
  all: boolean;
  sep: string;
  base: number;
  shiftN: number;
  ascii: boolean;
  quoteAll: boolean;
  wrapQuotes: boolean;
}

function convert(kind: Kind, s: string, o: Opts): string {
  const E = o.dir === "encode";
  switch (kind) {
    case "html": return E ? htmlEncode(s, o.all) : htmlDecode(s);
    case "hex": {
      if (E) return Array.from(enc.encode(s), (b) => b.toString(16).padStart(2, "0")).join(o.sep);
      const h = s.replace(/0x|\\x/gi, "").replace(/[^0-9a-f]/gi, "");
      if (h.length % 2) throw new Error("Hex input has an odd number of digits.");
      return dec.decode(new Uint8Array(h.match(/../g)?.map((x) => parseInt(x, 16)) ?? []));
    }
    case "binary": {
      const width = { 2: 8, 8: 3, 10: 0, 16: 2 }[o.base] ?? 8;
      if (E) return Array.from(enc.encode(s), (b) => b.toString(o.base).padStart(width, "0")).join(o.sep || " ");
      const parts = s.trim().split(/[\s,]+/).filter(Boolean);
      const bytes = parts.flatMap((p) => (o.base === 2 && p.length > 8 && p.length % 8 === 0 ? p.match(/.{8}/g)! : [p])).map((p) => {
        const n = parseInt(p, o.base);
        if (Number.isNaN(n) || n > 255) throw new Error(`“${p}” is not a valid base-${o.base} byte.`);
        return n;
      });
      return dec.decode(new Uint8Array(bytes));
    }
    case "unicode": {
      if (!E) return strUnescape(s);
      return Array.from(s).map((ch) => {
        const c = ch.codePointAt(0)!;
        if (!o.all && c < 128) return ch;
        if (o.sep === "html") return `&#x${c.toString(16).toUpperCase()};`;
        if (o.sep === "css") return `\\${c.toString(16)} `;
        if (o.sep === "py" && c > 0xffff) return `\\U${c.toString(16).padStart(8, "0")}`;
        if (o.sep === "es6" || c > 0xffff) return o.sep === "es6" ? `\\u{${c.toString(16)}}` : strEscape(ch, "json", true);
        return `\\u${c.toString(16).padStart(4, "0")}`;
      }).join("");
    }
    case "base32": return E ? base32Encode(enc.encode(s)) : dec.decode(base32Decode(s));
    case "base58": return E ? base58Encode(enc.encode(s)) : dec.decode(base58Decode(s));
    case "ascii85": return E ? a85Encode(enc.encode(s)) : dec.decode(a85Decode(s));
    case "morse":
      if (E) return s.toUpperCase().split("\n").map((l) => l.split(/\s+/).map((w) => [...w].map((c) => MORSE[c] ?? "").filter(Boolean).join(" ")).join(" / ")).join("\n");
      return s.split("\n").map((l) => l.trim().split(/\s*[/|]\s*|\s{3,}/).map((w) => w.split(/\s+/).map((c) => UNMORSE[c.replace(/[·•]/g, ".").replace(/[−–—_]/g, "-")] ?? (c ? "?" : "")).join("")).join(" ")).join("\n");
    case "rot13": return shift(s, 13);
    case "caesar":
      if (!E && o.all) return Array.from({ length: 25 }, (_, k) => `ROT${String(k + 1).padStart(2, " ")}  ${shift(s, -(k + 1))}`).join("\n");
      return shift(s, E ? o.shiftN : -o.shiftN);
    case "qp": return E ? qpEncode(s) : qpDecode(s);
    case "punycode": return s.split(/\r?\n/).map((line) => {
      if (!line.trim()) return line;
      try {
        const host = line.trim().replace(/^https?:\/\//, "").split("/")[0];
        if (E) return new URL(`http://${host}`).hostname;
        // decode: URL API won't, so do it label by label
        return host.split(".").map((l) => (l.startsWith("xn--") ? punyDecode(l.slice(4)) : l)).join(".");
      } catch {
        throw new Error(`“${line}” is not a valid domain name.`);
      }
    }).join("\n");
    case "json": case "java": case "js": {
      if (!E) return strUnescape(s.trim().replace(/^(["'`])([\s\S]*)\1$/, "$2"));
      const r = strEscape(s, kind, o.ascii);
      return o.wrapQuotes ? (kind === "js" ? `'${r}'` : `"${r}"`) : r;
    }
    case "sql": return E ? (o.wrapQuotes ? `'${s.replace(/'/g, "''")}'` : s.replace(/'/g, "''")) : s.replace(/^'([\s\S]*)'$/, "$1").replace(/''/g, "'");
    case "csv": {
      if (!E) return s.split("\n").map((l) => l.replace(/^"([\s\S]*)"$/, "$1").replace(/""/g, '"')).join("\n");
      return s.split("\n").map((l) => (o.quoteAll || /[",\n\r]|^\s|\s$/.test(l) ? `"${l.replace(/"/g, '""')}"` : l)).join("\n");
    }
    case "xml": return E ? s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!) : s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[e.toLowerCase()]));
  }
}

/** RFC 3492 Punycode decoder for one label. */
function punyDecode(input: string) {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  let n = 128, i = 0, bias = 72;
  const out: number[] = [];
  const b = input.lastIndexOf("-");
  for (let j = 0; j < Math.max(b, 0); j++) out.push(input.charCodeAt(j));
  const adapt = (delta: number, num: number, first: boolean) => {
    delta = first ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / num);
    let k = 0;
    while (delta > ((base - tMin) * tMax) >> 1) {
      delta = Math.floor(delta / (base - tMin));
      k += base;
    }
    return k + Math.floor(((base - tMin + 1) * delta) / (delta + skew));
  };
  for (let idx = b > 0 ? b + 1 : 0; idx < input.length; ) {
    const old = i;
    for (let w = 1, k = base; ; k += base) {
      const c = input.charCodeAt(idx++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
      if (digit >= base) throw new Error("bad punycode");
      i += digit * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < t) break;
      w *= base - t;
    }
    bias = adapt(i - old, out.length + 1, old === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

const SAMPLES: Record<Kind, [string, string]> = {
  html: ['<a href="/q?x=1&y=2">Tom & Jerry’s “café”</a>', "&lt;a href=&quot;/q?x=1&amp;y=2&quot;&gt;Tom &amp; Jerry&#8217;s &ldquo;caf&eacute;&rdquo;&lt;/a&gt;"],
  hex: ["Hello, alttab! ✓", "48 65 6c 6c 6f 2c 20 61 6c 74 74 61 62 21"],
  binary: ["Hi!", "01001000 01101001 00100001"],
  unicode: ["Café ☕ — 日本 🚀", "Caf\\u00e9 \\u2615 \\u2014 \\u65e5\\u672c \\ud83d\\ude80"],
  base32: ["Hello, world!", "JBSWY3DPFQQHO33SNRSCC==="],
  base58: ["Hello, world!", "72k1xXWG59wUsYv7h2"],
  ascii85: ["Hello, world!", "<~87cURD]i,\"Ebo80~>"],
  morse: ["SOS help is on the way", "... --- ... / .... . .-.. .--."],
  rot13: ["Why did the chicken cross the road?", "Gb trg gb gur bgure fvqr!"],
  caesar: ["Attack at dawn", "Dwwdfn dw gdzq"],
  qp: ["Grüße aus München — €10 = zehn Euro", "Gr=C3=BC=C3=9Fe aus M=C3=BCnchen =E2=80=94 =E2=82=AC10 =3D zehn Euro"],
  punycode: ["münchen.de\nbücher.example\n例え.テスト", "xn--mnchen-3ya.de\nxn--bcher-kva.example"],
  json: ['He said "hi"\n\tthen left \\ 🚀', '"He said \\"hi\\"\\n\\tthen left \\\\ \\ud83d\\ude80"'],
  java: ['String path = "C:\\temp\\new"; // tab\there', '"C:\\\\temp\\\\new\\n"'],
  js: ["It's a \"test\"\nwith `backticks` and ${x}", "'It\\'s a \"test\"\\nwith `backticks`'"],
  sql: ["O'Brien's book", "'O''Brien''s book'"],
  csv: ['Hello, world\nShe said "hi"\nplain', '"Hello, world"\n"She said ""hi"""'],
  xml: ['<note to="Ada" from=\'Alan\'>5 > 3 & 2 < 4</note>', "&lt;note&gt;5 &gt; 3 &amp; 2 &lt; 4&lt;/note&gt;"],
};
const ONE_WAY = new Set<Kind>(["rot13"]);

export default function Encode({ preset }: ToolProps) {
  const kind = (preset?.kind as Kind) ?? "html";
  const [dir, setDir] = useState<"encode" | "decode">("encode");
  const [all, setAll] = useState(kind === "unicode" ? false : false);
  const [sep, setSep] = useState(kind === "hex" ? " " : kind === "unicode" ? "js" : " ");
  const [base, setBase] = useState(2);
  const [shiftN, setShiftN] = useState(3);
  const [ascii, setAscii] = useState(false);
  const [quoteAll, setQuoteAll] = useState(false);
  const [wrapQuotes, setWrapQuotes] = useState(kind === "sql");
  const run = useCallback((input: string) => ({ output: convert(kind, input, { dir, all, sep, base, shiftN, ascii, quoteAll, wrapQuotes }) }), [kind, dir, all, sep, base, shiftN, ascii, quoteAll, wrapQuotes]);
  const labels: Partial<Record<Kind, [string, string]>> = { morse: ["Text → Morse", "Morse → Text"], caesar: ["Encrypt", "Decrypt"], punycode: ["Unicode → Punycode", "Punycode → Unicode"], json: ["Escape", "Unescape"], java: ["Escape", "Unescape"], js: ["Escape", "Unescape"], sql: ["Escape", "Unescape"], csv: ["Escape", "Unescape"], xml: ["Escape", "Unescape"], binary: ["Text → Numbers", "Numbers → Text"] };
  const [l1, l2] = labels[kind] ?? ["Encode", "Decode"];
  return (
    <Transform
      key={dir}
      id={`enc:${kind}:${dir}`}
      sample={SAMPLES[kind][dir === "encode" || ONE_WAY.has(kind) ? 0 : 1]}
      run={run}
      wrap
      options={
        <>
          {!ONE_WAY.has(kind) && <Segmented value={dir} onChange={setDir} options={[["encode", l1], ["decode", l2]]} />}
          {kind === "html" && dir === "encode" && <Toggle checked={all} onChange={setAll} label="Encode all non-ASCII" />}
          {kind === "hex" && dir === "encode" && <Select label="Separator" value={sep} onChange={setSep} options={[[" ", "Space"], ["", "None"], [":", "Colon"], ["\\x", "\\x"]]} />}
          {kind === "binary" && <Select label="Base" value={base} onChange={setBase} options={[[2, "Binary"], [8, "Octal"], [10, "Decimal"], [16, "Hex"]]} />}
          {kind === "unicode" && dir === "encode" && (
            <>
              <Select label="Style" value={sep} onChange={setSep} options={[["js", "\\uXXXX (JS/Java/JSON)"], ["es6", "\\u{X} (ES6)"], ["py", "Python \\U"], ["html", "&#xX; (HTML)"], ["css", "\\X (CSS)"]]} />
              <Toggle checked={all} onChange={setAll} label="Escape ASCII too" />
            </>
          )}
          {kind === "caesar" && <NumberInput label="Shift" value={shiftN} onChange={setShiftN} min={1} max={25} />}
          {kind === "caesar" && dir === "decode" && <Toggle checked={all} onChange={setAll} label="Brute-force all 25 shifts" />}
          {(kind === "json" || kind === "java" || kind === "js") && dir === "encode" && (
            <>
              <Toggle checked={ascii} onChange={setAscii} label="Escape non-ASCII" />
              <Toggle checked={wrapQuotes} onChange={setWrapQuotes} label="Add quotes" />
            </>
          )}
          {kind === "sql" && dir === "encode" && <Toggle checked={wrapQuotes} onChange={setWrapQuotes} label="Wrap in quotes" />}
          {kind === "csv" && dir === "encode" && <Toggle checked={quoteAll} onChange={setQuoteAll} label="Quote every line" />}
        </>
      }
    />
  );
}
