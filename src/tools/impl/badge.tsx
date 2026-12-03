"use client";

import { useMemo, useState } from "react";
import { CopyButton, Pane, Segmented, Select, TextInput } from "@/components/ui/kit";

/* Badges are rendered locally as SVG (shields.io "flat" geometry) so the preview never hits the network.
   Snippets point at img.shields.io so they work in READMEs. */

const COLORS: Record<string, string> = { brightgreen: "#4c1", green: "#97ca00", yellowgreen: "#a4a61d", yellow: "#dfb317", orange: "#fe7d37", red: "#e05d44", blue: "#007ec6", lightgrey: "#9f9f9f", grey: "#555", indigo: "#6366f1", purple: "#8b5cf6", pink: "#ec4899", black: "#111" };
const col = (c: string) => COLORS[c] ?? (/^[0-9a-f]{3,8}$/i.test(c) ? `#${c}` : c);

/** Approximate Verdana 11px text width (shields uses the same metric idea). */
function tw(s: string) {
  let w = 0;
  for (const c of s) w += /[ijlI.,:;'|!]/.test(c) ? 3.6 : /[mwMW@%]/.test(c) ? 10.4 : /[A-Z0-9]/.test(c) ? 7.6 : /[a-z]/.test(c) ? 6.6 : c === " " ? 3.9 : 7.2;
  return w;
}

let uid = 0;
export function badgeSvg(label: string, msg: string, color: string, style: string, labelColor = "grey") {
  const L = label ? tw(label) + 10 : 0, M = tw(msg) + 10;
  const id = `b${++uid}`;
  const upper = style === "for-the-badge";
  const h = upper ? 28 : 20;
  const lw = upper ? tw(label.toUpperCase()) * 1.15 + 20 : L, mw = upper ? tw(msg.toUpperCase()) * 1.15 + 20 : M, ww = lw + mw;
  const r = style === "flat-square" || upper ? 0 : 3;
  const grad = style === "plastic" ? `<linearGradient id="${id}s" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".1" stop-color="#aaa" stop-opacity=".1"/><stop offset=".9" stop-opacity=".3"/><stop offset="1" stop-opacity=".5"/></linearGradient>` : style === "flat" ? `<linearGradient id="${id}s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>` : "";
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const lt = upper ? esc(label.toUpperCase()) : esc(label), mt = upper ? esc(msg.toUpperCase()) : esc(msg);
  const fs = upper ? 10 : 11, ty = upper ? 18 : 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ww}" height="${h}" role="img" aria-label="${esc(label)}: ${esc(msg)}"><title>${esc(label)}: ${esc(msg)}</title>${grad}<clipPath id="${id}r"><rect width="${ww}" height="${h}" rx="${r}" fill="#fff"/></clipPath><g clip-path="url(#${id}r)"><rect width="${lw}" height="${h}" fill="${col(labelColor)}"/><rect x="${lw}" width="${mw}" height="${h}" fill="${col(color)}"/>${grad ? `<rect width="${ww}" height="${h}" fill="url(#${id}s)"/>` : ""}</g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="${fs}"${upper ? ' font-weight="bold" letter-spacing="1"' : ""}>${label ? `${!upper ? `<text x="${lw / 2}" y="${ty + 1}" fill="#010101" fill-opacity=".3">${lt}</text>` : ""}<text x="${lw / 2}" y="${ty}">${lt}</text>` : ""}${!upper ? `<text x="${lw + mw / 2}" y="${ty + 1}" fill="#010101" fill-opacity=".3">${mt}</text>` : ""}<text x="${lw + mw / 2}" y="${ty}">${mt}</text></g></svg>`;
}

const DYNAMIC: [string, string, (r: string, p: string) => string][] = [
  ["GitHub stars", "stars", (r) => `https://img.shields.io/github/stars/${r}`],
  ["CI status (Actions)", "build", (r) => `https://img.shields.io/github/actions/workflow/status/${r}/ci.yml?branch=main`],
  ["Latest release", "release", (r) => `https://img.shields.io/github/v/release/${r}`],
  ["License", "license", (r) => `https://img.shields.io/github/license/${r}`],
  ["Open issues", "issues", (r) => `https://img.shields.io/github/issues/${r}`],
  ["Last commit", "last commit", (r) => `https://img.shields.io/github/last-commit/${r}`],
  ["npm version", "npm", (_r, p) => `https://img.shields.io/npm/v/${p}`],
  ["npm downloads", "downloads", (_r, p) => `https://img.shields.io/npm/dm/${p}`],
  ["Bundle size", "minzip", (_r, p) => `https://img.shields.io/bundlephobia/minzip/${p}`],
  ["PyPI version", "pypi", (_r, p) => `https://img.shields.io/pypi/v/${p}`],
  ["Python versions", "python", (_r, p) => `https://img.shields.io/pypi/pyversions/${p}`],
  ["Docker pulls", "docker pulls", (r) => `https://img.shields.io/docker/pulls/${r}`],
];

export default function Badge() {
  const [label, setLabel] = useState("build");
  const [msg, setMsg] = useState("passing");
  const [color, setColor] = useState("brightgreen");
  const [labelColor, setLabelColor] = useState("grey");
  const [style, setStyle] = useState<"flat" | "flat-square" | "plastic" | "for-the-badge">("flat");
  const [logo, setLogo] = useState("");
  const [link, setLink] = useState("");
  const [repo, setRepo] = useState("vercel/next.js");
  const [pkg, setPkg] = useState("next");
  const [fmt, setFmt] = useState<"md" | "html" | "rst">("md");
  const enc = (s: string) => encodeURIComponent(s.replace(/-/g, "--").replace(/_/g, "__"));
  const url = `https://img.shields.io/badge/${label ? `${enc(label)}-` : ""}${enc(msg)}-${color.replace(/^#/, "")}?style=${style}${labelColor !== "grey" ? `&labelColor=${labelColor}` : ""}${logo ? `&logo=${encodeURIComponent(logo)}` : ""}`;
  const svg = useMemo(() => badgeSvg(label, msg, color, style, labelColor), [label, msg, color, style, labelColor]);
  const snippet = (u: string, alt: string) => fmt === "md" ? (link ? `[![${alt}](${u})](${link})` : `![${alt}](${u})`) : fmt === "html" ? (link ? `<a href="${link}"><img alt="${alt}" src="${u}"></a>` : `<img alt="${alt}" src="${u}">`) : `.. image:: ${u}\n   :alt: ${alt}${link ? `\n   :target: ${link}` : ""}`;
  const all = DYNAMIC.map(([n, , f]) => snippet(f(repo, pkg) + (style !== "flat" ? `${f(repo, pkg).includes("?") ? "&" : "?"}style=${style}` : ""), n)).join(fmt === "md" ? " " : "\n");
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
          <div className="grid grid-cols-2 gap-2">
            <TextInput value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (optional)" />
            <TextInput value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Message" />
            <TextInput value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="Logo (simple-icons slug, e.g. github)" />
            <TextInput value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link target (optional)" />
          </div>
          <div className="flex flex-wrap gap-1.5">{Object.entries(COLORS).map(([n, c]) => <button key={n} title={n} onClick={() => setColor(n)} className="h-6 w-6 rounded-md ring-offset-2 ring-offset-surface" style={{ background: c, boxShadow: color === n ? "0 0 0 2px var(--accent)" : undefined }} />)}<TextInput value={color} onChange={(e) => setColor(e.target.value)} className="h-6 w-28 font-mono text-[11px]" /></div>
          <div className="flex flex-wrap items-center gap-2"><Segmented value={style} onChange={setStyle} size="sm" options={[["flat", "flat"], ["flat-square", "square"], ["plastic", "plastic"], ["for-the-badge", "for-the-badge"]]} /><Select label="Label colour" value={labelColor} onChange={setLabelColor} options={Object.keys(COLORS).map((c) => [c, c] as const)} /></div>
        </div>
        <div className="space-y-3">
          <div className="flex min-h-28 items-center justify-center rounded-xl border border-border bg-surface p-6 shadow-card"><div className="scale-150" dangerouslySetInnerHTML={{ __html: svg }} /></div>
          <Segmented value={fmt} onChange={setFmt} size="sm" options={[["md", "Markdown"], ["html", "HTML"], ["rst", "reStructuredText"]]} />
          <Pane title="Snippet (shields.io)" actions={<CopyButton text={snippet(url, `${label} ${msg}`.trim())} />}><pre className="overflow-x-auto p-3 font-mono text-[11.5px] break-all whitespace-pre-wrap">{snippet(url, `${label} ${msg}`.trim())}</pre></Pane>
          <Pane title="Offline SVG (commit it to your repo)" actions={<CopyButton text={svg} />}><pre className="max-h-24 overflow-auto p-3 font-mono text-[10.5px] break-all whitespace-pre-wrap text-muted">{svg}</pre></Pane>
        </div>
      </div>
      <Pane title="Dynamic badges for your project" actions={<CopyButton text={all} label="Copy all" />}>
        <div className="flex flex-wrap gap-2 border-b border-border p-3"><TextInput value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/repo" className="w-56 font-mono" /><TextInput value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder="package name" className="w-44 font-mono" /></div>
        <ul className="divide-y divide-border text-[12.5px]">
          {DYNAMIC.map(([n, l, f]) => { const s = snippet(f(repo, pkg), n); return <li key={n} className="flex items-center gap-3 px-3.5 py-2"><span className="w-40 shrink-0 font-medium">{n}</span><span className="shrink-0" dangerouslySetInnerHTML={{ __html: badgeSvg(l, "…", "blue", style) }} /><code className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted">{s}</code><CopyButton text={s} label="" /></li>; })}
        </ul>
      </Pane>
    </div>
  );
}
