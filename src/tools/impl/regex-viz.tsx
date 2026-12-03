"use client";

import { useDeferredValue, useMemo } from "react";
import { usePref } from "@/lib/storage";
import { Button, downloadBlob, Status } from "@/components/ui/kit";

/* ───────── Parser ───────── */
type N =
  | { t: "lit"; text: string; kind: "char" | "class" | "anchor" | "esc" | "any" }
  | { t: "seq"; items: N[] }
  | { t: "alt"; opts: N[] }
  | { t: "group"; label: string; child: N }
  | { t: "rep"; child: N; min: number; max: number; lazy: boolean };

const ESC: Record<string, string> = { d: "digit", D: "non-digit", w: "word char", W: "non-word char", s: "whitespace", S: "non-whitespace", b: "word boundary", B: "non-boundary", n: "newline", t: "tab", r: "CR" };

function parse(src: string): N {
  let i = 0;
  let groupNo = 0;
  const alt = (): N => {
    const opts = [seq()];
    while (src[i] === "|") {
      i++;
      opts.push(seq());
    }
    return opts.length === 1 ? opts[0] : { t: "alt", opts };
  };
  const seq = (): N => {
    const items: N[] = [];
    while (i < src.length && src[i] !== "|" && src[i] !== ")") {
      let atom = term();
      // quantifiers
      for (;;) {
        const q = src.slice(i).match(/^(\*|\+|\?|\{(\d*)(,?)(\d*)\})(\?)?/);
        if (!q) break;
        i += q[0].length;
        let min = 0;
        let max = Infinity;
        if (q[1] === "+") min = 1;
        else if (q[1] === "?") max = 1;
        else if (q[1].startsWith("{")) {
          min = q[2] ? +q[2] : 0;
          max = q[3] ? (q[4] ? +q[4] : Infinity) : min;
        }
        atom = { t: "rep", child: atom, min, max, lazy: !!q[5] };
      }
      // merge consecutive plain chars
      const last = items[items.length - 1];
      if (atom.t === "lit" && atom.kind === "char" && last?.t === "lit" && last.kind === "char") last.text += atom.text;
      else items.push(atom);
    }
    return items.length === 1 ? items[0] : { t: "seq", items };
  };
  const term = (): N => {
    const c = src[i];
    if (c === "(") {
      i++;
      let label: string;
      const m = src.slice(i).match(/^\?(?::|=|!|<=|<!|P?<([A-Za-z_]\w*)>)/);
      if (m) {
        i += m[0].length;
        label = m[1] ? `group “${m[1]}” #${++groupNo}` : { "?:": "non-capturing", "?=": "followed by", "?!": "not followed by", "?<=": "preceded by", "?<!": "not preceded by" }[m[0]] ?? "group";
      } else label = `group #${++groupNo}`;
      const child = alt();
      if (src[i] !== ")") throw new Error("Unclosed group: missing “)”.");
      i++;
      return { t: "group", label, child };
    }
    if (c === "[") {
      let j = i + 1;
      if (src[j] === "^") j++;
      if (src[j] === "]") j++;
      while (j < src.length && src[j] !== "]") j += src[j] === "\\" ? 2 : 1;
      if (j >= src.length) throw new Error("Unclosed character class: missing “]”.");
      const body = src.slice(i + 1, j);
      i = j + 1;
      return { t: "lit", text: body.startsWith("^") ? `none of: ${body.slice(1)}` : `one of: ${body}`, kind: "class" };
    }
    if (c === "\\") {
      const n = src[i + 1];
      i += 2;
      if (n === "k" && src[i] === "<") {
        const e = src.indexOf(">", i);
        const name = src.slice(i + 1, e);
        i = e + 1;
        return { t: "lit", text: `back-ref “${name}”`, kind: "esc" };
      }
      if (/[1-9]/.test(n)) return { t: "lit", text: `back-ref #${n}`, kind: "esc" };
      if (n === "u" || n === "x") {
        const m = src.slice(i).match(n === "u" ? /^(\{[0-9a-f]+\}|[0-9a-f]{4})/i : /^[0-9a-f]{2}/i);
        i += m?.[0].length ?? 0;
        return { t: "lit", text: `\\${n}${m?.[0] ?? ""}`, kind: "esc" };
      }
      if (ESC[n]) return { t: "lit", text: ESC[n], kind: /[bB]/.test(n) ? "anchor" : "esc" };
      return { t: "lit", text: n, kind: "char" };
    }
    if (c === "^") { i++; return { t: "lit", text: "start", kind: "anchor" }; }
    if (c === "$") { i++; return { t: "lit", text: "end", kind: "anchor" }; }
    if (c === ".") { i++; return { t: "lit", text: "any char", kind: "any" }; }
    if (/[*+?{]/.test(c) && !(c === "{" && !/^\{\d/.test(src.slice(i)))) throw new Error(`Nothing to repeat before “${c}” at position ${i}.`);
    i++;
    return { t: "lit", text: c, kind: "char" };
  };
  const root = alt();
  if (i < src.length) throw new Error(`Unexpected “${src[i]}” at position ${i}.`);
  return root;
}

/* ───────── Layout & render ───────── */
interface Box { w: number; h: number; up: number; draw: (x: number, y: number) => string }
const CW = 7.4;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const COLORS: Record<string, [string, string]> = { char: ["#eef2ff", "#4338ca"], class: ["#ecfdf5", "#047857"], anchor: ["#fdf2f8", "#be185d"], esc: ["#fffbeb", "#b45309"], any: ["#f1f5f9", "#334155"] };

function layout(n: N): Box {
  if (n.t === "lit") {
    const label = n.kind === "char" ? `"${n.text}"` : n.text;
    const w = Math.max(30, label.length * CW + 20);
    const [bg, fg] = COLORS[n.kind];
    return { w, h: 28, up: 14, draw: (x, y) => `<rect x="${x}" y="${y - 14}" width="${w}" height="28" rx="${n.kind === "char" ? 6 : 14}" fill="${bg}" stroke="${fg}" stroke-opacity=".5"/><text x="${x + w / 2}" y="${y + 4}" text-anchor="middle" fill="${fg}">${esc(label)}</text>` };
  }
  if (n.t === "seq") {
    const kids = n.items.map(layout);
    const gap = 16;
    const up = Math.max(...kids.map((k) => k.up));
    const down = Math.max(...kids.map((k) => k.h - k.up));
    const w = kids.reduce((s, k) => s + k.w, 0) + gap * (kids.length - 1);
    return { w, h: up + down, up, draw: (x, y) => { let cx = x; let out = ""; kids.forEach((k, idx) => { out += k.draw(cx, y); cx += k.w; if (idx < kids.length - 1) { out += `<path d="M${cx} ${y}h${gap}"/>`; cx += gap; } }); return out; } };
  }
  if (n.t === "alt") {
    const kids = n.opts.map(layout);
    const vgap = 12;
    const inner = Math.max(...kids.map((k) => k.w));
    const w = inner + 48;
    const h = kids.reduce((s, k) => s + k.h, 0) + vgap * (kids.length - 1);
    const up = kids[0].up;
    return {
      w, h, up,
      draw: (x, y) => {
        let out = "";
        let top = y - up;
        kids.forEach((k, idx) => {
          const ky = top + k.up;
          const kx = x + 24 + (inner - k.w) / 2;
          if (idx === 0) out += `<path d="M${x} ${y}H${kx}"/><path d="M${kx + k.w} ${ky}H${x + w}"/>`;
          else out += `<path d="M${x} ${y}q12 0 12 12V${ky - 12}q0 12 12 12H${kx}"/><path d="M${kx + k.w} ${ky}H${x + w - 24}q12 0 12 -12V${y + 12}q0 -12 12 -12"/>`;
          out += k.draw(kx, ky);
          top += k.h + vgap;
        });
        return out;
      },
    };
  }
  if (n.t === "group") {
    const k = layout(n.child);
    const label = n.label;
    const w = Math.max(k.w + 24, label.length * 6.2 + 16);
    return { w, h: k.h + 34, up: k.up + 24, draw: (x, y) => { const kx = x + (w - k.w) / 2; return `<rect x="${x}" y="${y - k.up - 24}" width="${w}" height="${k.h + 34}" rx="8" fill="none" stroke="#94a3b8" stroke-dasharray="4 3"/><text x="${x + 8}" y="${y - k.up - 11}" class="lbl">${esc(label)}</text><path d="M${x} ${y}H${kx}"/><path d="M${kx + k.w} ${y}H${x + w}"/>${k.draw(kx, y)}`; } };
  }
  // repetition
  const k = layout(n.child);
  const optional = n.min === 0;
  const loops = n.max > 1;
  const label = n.min === 0 && n.max === Infinity ? "" : n.max === Infinity ? `${n.min}+ times` : n.min === n.max ? `${n.min}×` : n.max === 1 ? "" : `${n.min}–${n.max} times`;
  const extraUp = optional ? 22 : 0;
  const extraDown = loops ? 26 : 0;
  const w = k.w + 40;
  return {
    w, h: k.h + extraUp + extraDown, up: k.up + extraUp,
    draw: (x, y) => {
      const kx = x + 20;
      let out = `<path d="M${x} ${y}H${kx}"/><path d="M${kx + k.w} ${y}H${x + w}"/>` + k.draw(kx, y);
      if (optional) out += `<path d="M${x} ${y}q10 0 10 -10V${y - k.up - 12}q0 -10 10 -10H${x + w - 20}q10 0 10 10V${y - 10}q0 10 10 10"/>`;
      if (loops) {
        const by = y + (k.h - k.up) + 14;
        out += `<path d="M${kx + k.w} ${y}q10 0 10 10V${by - 10}q0 10 -10 10H${kx}q-10 0 -10 -10V${y + 10}q0 -10 10 -10" marker-end="url(#arr)"/>`;
        if (label || n.lazy) out += `<text x="${x + w / 2}" y="${by + 12}" text-anchor="middle" class="lbl">${esc(label)}${n.lazy ? " (lazy)" : ""}</text>`;
      } else if (n.lazy) out += `<text x="${x + w / 2}" y="${y - k.up - 26}" text-anchor="middle" class="lbl">lazy</text>`;
      return out;
    },
  };
}

function render(root: N) {
  const b = layout(root);
  const pad = 24;
  const W = b.w + pad * 2 + 40;
  const H = b.h + pad * 2 + 16;
  const y = pad + b.up + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12.5">
<style>path{fill:none;stroke:#64748b;stroke-width:1.6}.lbl{font-size:10.5px;fill:#64748b;font-family:ui-sans-serif,system-ui,sans-serif}</style>
<defs><marker id="arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:#64748b;stroke:none"/></marker></defs>
<rect width="100%" height="100%" fill="#ffffff"/>
<circle cx="${pad}" cy="${y}" r="6" fill="#6d5cff"/><path d="M${pad + 6} ${y}H${pad + 20}"/>
${b.draw(pad + 20, y)}
<path d="M${pad + 20 + b.w} ${y}H${pad + 34 + b.w}"/><circle cx="${pad + 40 + b.w}" cy="${y}" r="6" fill="none" stroke="#6d5cff" stroke-width="3"/>
</svg>`;
}

export default function RegexViz() {
  const [src, setSrc] = usePref("rxviz:src", String.raw`^(?<user>[\w.+-]+)@(?<domain>[a-z0-9-]+(?:\.[a-z0-9-]+)*)\.(com|org|io)$`);
  const d = useDeferredValue(src);
  const res = useMemo(() => {
    try {
      const body = d.replace(/^\/(.*)\/[gimsuyd]*$/, "$1");
      new RegExp(body);
      return { svg: render(parse(body)) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [d]);
  return (
    <div className="space-y-4">
      <div className="flex items-center rounded-xl border border-border bg-surface px-3 font-mono shadow-card focus-within:border-accent">
        <span className="text-faint">/</span>
        <input value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} className="h-12 flex-1 bg-transparent px-1 text-[15px] outline-none" />
        <span className="text-faint">/</span>
      </div>
      {res.error && <Status kind="error">{res.error}</Status>}
      {res.svg && (
        <>
          <div className="overflow-auto rounded-2xl border border-border bg-white p-4 shadow-card" dangerouslySetInnerHTML={{ __html: res.svg }} />
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted">
            <Button size="sm" onClick={() => downloadBlob(res.svg!, "regex-diagram.svg", "image/svg+xml")}>Download SVG</Button>
            {[["Literal text", "char"], ["Character class", "class"], ["Escape / shorthand", "esc"], ["Anchor / boundary", "anchor"]].map(([l, k]) => (
              <span key={k} className="flex items-center gap-1.5"><span className="h-3 w-5 rounded border" style={{ background: COLORS[k][0], borderColor: COLORS[k][1] }} />{l}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
