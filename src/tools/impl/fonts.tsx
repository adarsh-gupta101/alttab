"use client";

import { useEffect, useState } from "react";
import { Shuffle } from "lucide-react";
import { Button, CopyButton, Pane, Select, TextInput } from "@/components/ui/kit";

const FONTS: [string, string][] = [
  ["Inter", "sans"], ["Roboto", "sans"], ["Open Sans", "sans"], ["Lato", "sans"], ["Montserrat", "sans"], ["Poppins", "sans"], ["Nunito", "sans"], ["Work Sans", "sans"], ["DM Sans", "sans"], ["Manrope", "sans"], ["Plus Jakarta Sans", "sans"], ["Outfit", "sans"],
  ["Space Grotesk", "sans"], ["Sora", "sans"], ["Figtree", "sans"], ["IBM Plex Sans", "sans"], ["Source Sans 3", "sans"], ["Rubik", "sans"], ["Raleway", "sans"], ["Archivo", "sans"],
  ["Playfair Display", "serif"], ["Merriweather", "serif"], ["Lora", "serif"], ["Libre Baskerville", "serif"], ["Source Serif 4", "serif"], ["Fraunces", "serif"], ["DM Serif Display", "serif"], ["Crimson Pro", "serif"], ["EB Garamond", "serif"], ["Cormorant Garamond", "serif"], ["Instrument Serif", "serif"],
  ["JetBrains Mono", "mono"], ["Fira Code", "mono"], ["IBM Plex Mono", "mono"], ["Space Mono", "mono"], ["Source Code Pro", "mono"],
  ["Bebas Neue", "display"], ["Oswald", "display"], ["Abril Fatface", "display"], ["Righteous", "display"], ["Caveat", "handwriting"], ["Pacifico", "handwriting"],
];
const PAIRS: [string, string, string][] = [["Playfair Display", "Inter", "Editorial"], ["Space Grotesk", "Inter", "Tech startup"], ["Fraunces", "DM Sans", "Warm & modern"], ["Montserrat", "Merriweather", "Classic blog"], ["Poppins", "Lora", "Friendly"], ["DM Serif Display", "DM Sans", "Elegant"], ["Bebas Neue", "Roboto", "Bold marketing"], ["Instrument Serif", "Figtree", "Design studio"], ["Sora", "Source Serif 4", "Contrast"], ["Outfit", "JetBrains Mono", "Developer docs"], ["Oswald", "Open Sans", "News"], ["EB Garamond", "Work Sans", "Literary"]];
const fallback = (f: string) => ({ sans: "sans-serif", serif: "serif", mono: "monospace", display: "sans-serif", handwriting: "cursive" })[FONTS.find((x) => x[0] === f)?.[1] ?? "sans"];

function useGoogleFont(family: string) {
  useEffect(() => {
    const id = "gf-" + family.replace(/\s/g, "-");
    if (document.getElementById(id)) return;
    const l = document.createElement("link");
    l.id = id;
    l.rel = "stylesheet";
    l.href = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@400;600;700&display=swap`;
    document.head.appendChild(l);
  }, [family]);
}

export default function Fonts() {
  const [head, setHead] = useState("Space Grotesk");
  const [body, setBody] = useState("Inter");
  const [title, setTitle] = useState("Ship faster with tools that respect your privacy");
  const [size, setSize] = useState(44);
  useGoogleFont(head);
  useGoogleFont(body);
  const link = `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=${head.replace(/ /g, "+")}:wght@600;700&family=${body.replace(/ /g, "+")}:wght@400;600&display=swap" rel="stylesheet">`;
  const css = `h1, h2, h3 { font-family: "${head}", ${fallback(head)}; }\nbody { font-family: "${body}", ${fallback(body)}; }`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3 shadow-card">
        <Select label="Heading" value={head} onChange={setHead} options={FONTS.map(([f, c]) => [f, `${f} · ${c}`] as [string, string])} />
        <Select label="Body" value={body} onChange={setBody} options={FONTS.map(([f, c]) => [f, `${f} · ${c}`] as [string, string])} />
        <label className="flex items-center gap-2 text-[12px] text-muted">Size <input type="range" min={24} max={80} value={size} onChange={(e) => setSize(+e.target.value)} className="accent-[var(--accent)]" /></label>
        <Button size="sm" onClick={() => { const p = PAIRS[Math.floor(Math.random() * PAIRS.length)]; setHead(p[0]); setBody(p[1]); }}><Shuffle className="h-3.5 w-3.5" /> Random pair</Button>
      </div>
      <div className="flex flex-wrap gap-1.5">{PAIRS.map(([h, b, l]) => <button key={l} onClick={() => { setHead(h); setBody(b); }} className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[12px] hover:border-accent">{l}: {h} + {b}</button>)}</div>
      <div className="rounded-2xl border border-border bg-surface p-8 shadow-card sm:p-12">
        <TextInput value={title} onChange={(e) => setTitle(e.target.value)} className="mb-6 w-full border-dashed !bg-transparent text-xs" />
        <h1 style={{ fontFamily: `"${head}", ${fallback(head)}`, fontSize: size, lineHeight: 1.1 }} className="font-bold tracking-tight">{title}</h1>
        <p style={{ fontFamily: `"${body}", ${fallback(body)}` }} className="mt-5 max-w-2xl text-[17px] leading-relaxed text-muted">
          Good typography is invisible. The heading sets the tone and the body carries the reading. Pair a characterful display face with a calm, highly legible text face, and keep line length around 60–75 characters.
        </p>
        <h3 style={{ fontFamily: `"${head}", ${fallback(head)}` }} className="mt-8 text-xl font-semibold">A smaller heading</h3>
        <p style={{ fontFamily: `"${body}", ${fallback(body)}` }} className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">
          0123456789 · The quick brown fox jumps over the lazy dog. <b>Bold</b>, <i>italic</i>, and <a className="text-accent underline">a link</a>.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="<head>" actions={<CopyButton text={link} />}><pre className="overflow-x-auto p-3.5 font-mono text-[11.5px]">{link}</pre></Pane>
        <Pane title="CSS" actions={<CopyButton text={css} />}><pre className="overflow-x-auto p-3.5 font-mono text-[12px]">{css}</pre></Pane>
      </div>
      <p className="text-xs text-faint">Fonts are loaded from Google Fonts to preview them; nothing you type is sent.</p>
    </div>
  );
}
