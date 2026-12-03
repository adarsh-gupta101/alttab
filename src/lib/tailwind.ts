/* Two-way Tailwind ⇄ CSS mapping for the core utilities (Tailwind v3/v4 defaults). */
import { TAILWIND } from "./tailwindColors";

const SPACING: Record<string, string> = { "0": "0px", px: "1px" };
[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96].forEach((n) => (SPACING[String(n)] = `${n / 4}rem`));
const FRACTIONS: Record<string, string> = { "1/2": "50%", "1/3": "33.333333%", "2/3": "66.666667%", "1/4": "25%", "3/4": "75%", "1/5": "20%", "2/5": "40%", "3/5": "60%", "4/5": "80%", "1/6": "16.666667%", "5/6": "83.333333%", full: "100%" };
const FONT_SIZE: Record<string, [string, string]> = { xs: ["0.75rem", "1rem"], sm: ["0.875rem", "1.25rem"], base: ["1rem", "1.5rem"], lg: ["1.125rem", "1.75rem"], xl: ["1.25rem", "1.75rem"], "2xl": ["1.5rem", "2rem"], "3xl": ["1.875rem", "2.25rem"], "4xl": ["2.25rem", "2.5rem"], "5xl": ["3rem", "1"], "6xl": ["3.75rem", "1"], "7xl": ["4.5rem", "1"], "8xl": ["6rem", "1"], "9xl": ["8rem", "1"] };
const WEIGHT: Record<string, string> = { thin: "100", extralight: "200", light: "300", normal: "400", medium: "500", semibold: "600", bold: "700", extrabold: "800", black: "900" };
const RADIUS: Record<string, string> = { none: "0px", sm: "0.125rem", "": "0.25rem", md: "0.375rem", lg: "0.5rem", xl: "0.75rem", "2xl": "1rem", "3xl": "1.5rem", full: "9999px" };
const SHADOW: Record<string, string> = {
  sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)", "": "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)", md: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
  lg: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)", xl: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)", "2xl": "0 25px 50px -12px rgb(0 0 0 / 0.25)", inner: "inset 0 2px 4px 0 rgb(0 0 0 / 0.05)", none: "0 0 #0000",
};
const MAXW: Record<string, string> = { xs: "20rem", sm: "24rem", md: "28rem", lg: "32rem", xl: "36rem", "2xl": "42rem", "3xl": "48rem", "4xl": "56rem", "5xl": "64rem", "6xl": "72rem", "7xl": "80rem", prose: "65ch", none: "none", full: "100%", screen: "100vw" };
const LEADING: Record<string, string> = { none: "1", tight: "1.25", snug: "1.375", normal: "1.5", relaxed: "1.625", loose: "2", "3": ".75rem", "4": "1rem", "5": "1.25rem", "6": "1.5rem", "7": "1.75rem", "8": "2rem", "9": "2.25rem", "10": "2.5rem" };
const TRACKING: Record<string, string> = { tighter: "-0.05em", tight: "-0.025em", normal: "0em", wide: "0.025em", wider: "0.05em", widest: "0.1em" };
const SCREENS: Record<string, string> = { sm: "640px", md: "768px", lg: "1024px", xl: "1280px", "2xl": "1536px" };
const COLORS: Record<string, string> = { inherit: "inherit", current: "currentColor", transparent: "transparent", black: "#000000", white: "#ffffff" };
TAILWIND.forEach((c) => (COLORS[c.name] = c.hex));

const SIDES: Record<string, string[]> = { "": [""], x: ["-left", "-right"], y: ["-top", "-bottom"], t: ["-top"], r: ["-right"], b: ["-bottom"], l: ["-left"], s: ["-inline-start"], e: ["-inline-end"] };

const STATIC: Record<string, string> = {
  block: "display: block", "inline-block": "display: inline-block", inline: "display: inline", flex: "display: flex", "inline-flex": "display: inline-flex", grid: "display: grid", "inline-grid": "display: inline-grid", hidden: "display: none", contents: "display: contents", table: "display: table",
  static: "position: static", relative: "position: relative", absolute: "position: absolute", fixed: "position: fixed", sticky: "position: sticky",
  "flex-row": "flex-direction: row", "flex-row-reverse": "flex-direction: row-reverse", "flex-col": "flex-direction: column", "flex-col-reverse": "flex-direction: column-reverse",
  "flex-wrap": "flex-wrap: wrap", "flex-nowrap": "flex-wrap: nowrap", "flex-1": "flex: 1 1 0%", "flex-auto": "flex: 1 1 auto", "flex-initial": "flex: 0 1 auto", "flex-none": "flex: none",
  grow: "flex-grow: 1", "grow-0": "flex-grow: 0", shrink: "flex-shrink: 1", "shrink-0": "flex-shrink: 0",
  "items-start": "align-items: flex-start", "items-end": "align-items: flex-end", "items-center": "align-items: center", "items-baseline": "align-items: baseline", "items-stretch": "align-items: stretch",
  "justify-start": "justify-content: flex-start", "justify-end": "justify-content: flex-end", "justify-center": "justify-content: center", "justify-between": "justify-content: space-between", "justify-around": "justify-content: space-around", "justify-evenly": "justify-content: space-evenly",
  "self-auto": "align-self: auto", "self-start": "align-self: flex-start", "self-end": "align-self: flex-end", "self-center": "align-self: center", "self-stretch": "align-self: stretch",
  "content-center": "align-content: center", "content-between": "align-content: space-between", "place-items-center": "place-items: center", "place-content-center": "place-content: center",
  "text-left": "text-align: left", "text-center": "text-align: center", "text-right": "text-align: right", "text-justify": "text-align: justify",
  uppercase: "text-transform: uppercase", lowercase: "text-transform: lowercase", capitalize: "text-transform: capitalize", "normal-case": "text-transform: none",
  italic: "font-style: italic", "not-italic": "font-style: normal", underline: "text-decoration-line: underline", "line-through": "text-decoration-line: line-through", "no-underline": "text-decoration-line: none",
  truncate: "overflow: hidden; text-overflow: ellipsis; white-space: nowrap", "whitespace-nowrap": "white-space: nowrap", "whitespace-pre": "white-space: pre", "whitespace-pre-wrap": "white-space: pre-wrap", "whitespace-normal": "white-space: normal",
  "break-words": "overflow-wrap: break-word", "break-all": "word-break: break-all",
  "overflow-hidden": "overflow: hidden", "overflow-auto": "overflow: auto", "overflow-scroll": "overflow: scroll", "overflow-visible": "overflow: visible", "overflow-x-auto": "overflow-x: auto", "overflow-y-auto": "overflow-y: auto", "overflow-x-hidden": "overflow-x: hidden", "overflow-y-hidden": "overflow-y: hidden",
  "cursor-pointer": "cursor: pointer", "cursor-default": "cursor: default", "cursor-not-allowed": "cursor: not-allowed", "cursor-text": "cursor: text", "cursor-move": "cursor: move", "cursor-wait": "cursor: wait",
  "select-none": "user-select: none", "select-text": "user-select: text", "select-all": "user-select: all", "pointer-events-none": "pointer-events: none", "pointer-events-auto": "pointer-events: auto",
  visible: "visibility: visible", invisible: "visibility: hidden", "border-solid": "border-style: solid", "border-dashed": "border-style: dashed", "border-dotted": "border-style: dotted", "border-none": "border-style: none",
  "object-cover": "object-fit: cover", "object-contain": "object-fit: contain", "object-fill": "object-fit: fill", "object-center": "object-position: center",
  "aspect-square": "aspect-ratio: 1 / 1", "aspect-video": "aspect-ratio: 16 / 9", "aspect-auto": "aspect-ratio: auto",
  "font-sans": 'font-family: ui-sans-serif, system-ui, sans-serif', "font-serif": 'font-family: ui-serif, Georgia, serif', "font-mono": 'font-family: ui-monospace, SFMono-Regular, Menlo, monospace',
  "mx-auto": "margin-left: auto; margin-right: auto", "my-auto": "margin-top: auto; margin-bottom: auto", "m-auto": "margin: auto", "ml-auto": "margin-left: auto", "mr-auto": "margin-right: auto",
  "w-auto": "width: auto", "w-screen": "width: 100vw", "w-fit": "width: fit-content", "w-min": "width: min-content", "w-max": "width: max-content", "h-auto": "height: auto", "h-screen": "height: 100vh", "h-dvh": "height: 100dvh", "h-fit": "height: fit-content", "min-h-screen": "min-height: 100vh", "min-w-0": "min-width: 0px", "min-h-0": "min-height: 0px",
  transition: "transition-property: color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, filter, backdrop-filter; transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1); transition-duration: 150ms",
  "transition-all": "transition-property: all; transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1); transition-duration: 150ms", "transition-colors": "transition-property: color, background-color, border-color, text-decoration-color, fill, stroke; transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1); transition-duration: 150ms",
  "ease-linear": "transition-timing-function: linear", "ease-in": "transition-timing-function: cubic-bezier(0.4, 0, 1, 1)", "ease-out": "transition-timing-function: cubic-bezier(0, 0, 0.2, 1)", "ease-in-out": "transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1)",
  "sr-only": "position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border-width: 0",
  "list-none": "list-style-type: none", "list-disc": "list-style-type: disc", "list-decimal": "list-style-type: decimal", "box-border": "box-sizing: border-box", "box-content": "box-sizing: content-box",
  "outline-none": "outline: 2px solid transparent; outline-offset: 2px", antialiased: "-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale",
};

function hexA(hex: string, a: number) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${a})`;
}

function arb(v: string) {
  return v.replace(/_/g, " ");
}

/** Convert one utility (without variants) to CSS declarations. */
export function utilityToCss(u: string): string | null {
  const neg = u.startsWith("-");
  const cls = neg ? u.slice(1) : u;
  if (STATIC[cls]) return STATIC[cls];
  let m: RegExpMatchArray | null;
  const space = (v: string) => (v.startsWith("[") ? arb(v.slice(1, -1)) : SPACING[v] ?? FRACTIONS[v] ?? (v === "auto" ? "auto" : null));
  const sign = (v: string) => (neg && v !== "0px" && v !== "auto" ? `-${v}` : v);

  if ((m = cls.match(/^(p|m)([xytrblse]?)-(.+)$/))) {
    const v = space(m[3]);
    if (!v) return null;
    return SIDES[m[2]].map((s) => `${m![1] === "p" ? "padding" : "margin"}${s}: ${m![1] === "m" ? sign(v) : v}`).join("; ");
  }
  if ((m = cls.match(/^gap(-[xy])?-(.+)$/))) {
    const v = space(m[2]);
    return v ? `${m[1] === "-x" ? "column-gap" : m[1] === "-y" ? "row-gap" : "gap"}: ${v}` : null;
  }
  if ((m = cls.match(/^(w|h|min-w|min-h|max-h|size)-(.+)$/))) {
    const prop = { w: "width", h: "height", "min-w": "min-width", "min-h": "min-height", "max-h": "max-height", size: "size" }[m[1]]!;
    const v = space(m[2]) ?? (m[2] === "screen" ? (prop.includes("width") ? "100vw" : "100vh") : null);
    if (!v) return null;
    return prop === "size" ? `width: ${v}; height: ${v}` : `${prop}: ${v}`;
  }
  if ((m = cls.match(/^max-w-(.+)$/))) return MAXW[m[1]] ? `max-width: ${MAXW[m[1]]}` : m[1].startsWith("[") ? `max-width: ${arb(m[1].slice(1, -1))}` : null;
  if ((m = cls.match(/^(inset|inset-x|inset-y|top|right|bottom|left)-(.+)$/))) {
    const v = space(m[2]);
    if (!v) return null;
    const props = m[1] === "inset" ? ["top", "right", "bottom", "left"] : m[1] === "inset-x" ? ["left", "right"] : m[1] === "inset-y" ? ["top", "bottom"] : [m[1]];
    return props.map((p) => `${p}: ${sign(v)}`).join("; ");
  }
  if ((m = cls.match(/^text-(xs|sm|base|lg|[2-9]?xl)$/))) return `font-size: ${FONT_SIZE[m[1]][0]}; line-height: ${FONT_SIZE[m[1]][1]}`;
  if ((m = cls.match(/^font-(\w+)$/)) && WEIGHT[m[1]]) return `font-weight: ${WEIGHT[m[1]]}`;
  if ((m = cls.match(/^leading-(.+)$/)) && LEADING[m[1]]) return `line-height: ${LEADING[m[1]]}`;
  if ((m = cls.match(/^tracking-(.+)$/)) && TRACKING[m[1]]) return `letter-spacing: ${TRACKING[m[1]]}`;
  if ((m = cls.match(/^rounded(?:-([trblse]{1,2}))?(?:-(none|sm|md|lg|xl|2xl|3xl|full))?$/))) {
    const v = RADIUS[m[2] ?? ""];
    const corners: Record<string, string[]> = { t: ["top-left", "top-right"], r: ["top-right", "bottom-right"], b: ["bottom-right", "bottom-left"], l: ["top-left", "bottom-left"], tl: ["top-left"], tr: ["top-right"], br: ["bottom-right"], bl: ["bottom-left"] };
    return m[1] ? (corners[m[1]] ?? []).map((c) => `border-${c}-radius: ${v}`).join("; ") : `border-radius: ${v}`;
  }
  if ((m = cls.match(/^shadow(?:-(sm|md|lg|xl|2xl|inner|none))?$/))) return `box-shadow: ${SHADOW[m[1] ?? ""]}`;
  if ((m = cls.match(/^border(?:-([xytrbl]))?(?:-(0|2|4|8))?$/))) return SIDES[m[1] ?? ""].map((s) => `border${s}-width: ${m![2] ?? "1"}px`).join("; ");
  if ((m = cls.match(/^opacity-(\d+)$/))) return `opacity: ${+m[1] / 100}`;
  if ((m = cls.match(/^z-(\d+|auto)$/))) return `z-index: ${m[1]}`;
  if ((m = cls.match(/^duration-(\d+)$/))) return `transition-duration: ${m[1]}ms`;
  if ((m = cls.match(/^grid-cols-(\d+|none)$/))) return `grid-template-columns: ${m[1] === "none" ? "none" : `repeat(${m[1]}, minmax(0, 1fr))`}`;
  if ((m = cls.match(/^grid-rows-(\d+)$/))) return `grid-template-rows: repeat(${m[1]}, minmax(0, 1fr))`;
  if ((m = cls.match(/^(col|row)-span-(\d+|full)$/))) return `grid-${m[1] === "col" ? "column" : "row"}: ${m[2] === "full" ? "1 / -1" : `span ${m[2]} / span ${m[2]}`}`;
  if ((m = cls.match(/^scale-(\d+)$/))) return `transform: scale(${+m[1] / 100})`;
  if ((m = cls.match(/^rotate-(\d+)$/))) return `transform: rotate(${neg ? "-" : ""}${m[1]}deg)`;
  if ((m = cls.match(/^translate-([xy])-(.+)$/))) { const v = space(m[2]); return v ? `transform: translate${m[1].toUpperCase()}(${sign(v)})` : null; }
  if ((m = cls.match(/^(text|bg|border|ring|fill|stroke|outline|decoration|accent|caret|placeholder)-([a-z]+(?:-\d{2,3})?|\[[^\]]+\])(?:\/(\d+))?$/))) {
    const raw = m[2].startsWith("[") ? arb(m[2].slice(1, -1)) : COLORS[m[2]];
    if (!raw) return null;
    const val = m[3] && raw.startsWith("#") ? hexA(raw, +m[3] / 100) : raw;
    const prop = { text: "color", bg: "background-color", border: "border-color", ring: "--tw-ring-color", fill: "fill", stroke: "stroke", outline: "outline-color", decoration: "text-decoration-color", accent: "accent-color", caret: "caret-color", placeholder: "color" }[m[1]]!;
    return `${prop}: ${val}`;
  }
  if ((m = cls.match(/^text-\[(.+)\]$/))) return /^\d|^\./.test(m[1]) ? `font-size: ${arb(m[1])}` : `color: ${arb(m[1])}`;
  if ((m = cls.match(/^\[([\w-]+):(.+)\]$/))) return `${m[1]}: ${arb(m[2])}`;
  return null;
}

const PSEUDO: Record<string, string> = { hover: ":hover", focus: ":focus", "focus-visible": ":focus-visible", "focus-within": ":focus-within", active: ":active", visited: ":visited", disabled: ":disabled", checked: ":checked", first: ":first-child", last: ":last-child", odd: ":nth-child(odd)", even: ":nth-child(even)", "group-hover": ":hover", placeholder: "::placeholder", before: "::before", after: "::after" };

export function tailwindToCss(classes: string, selector = ".element") {
  const rules = new Map<string, string[]>();
  const unknown: string[] = [];
  for (const full of classes.split(/\s+/).filter(Boolean)) {
    const parts = full.split(":");
    const util = parts.pop()!.replace(/^!/, "");
    const important = full.includes("!");
    const css = utilityToCss(util);
    if (!css) {
      unknown.push(full);
      continue;
    }
    let sel = selector;
    let media = "";
    for (const v of parts) {
      if (SCREENS[v]) media = `@media (min-width: ${SCREENS[v]})`;
      else if (v === "dark") media = "@media (prefers-color-scheme: dark)";
      else if (v === "motion-reduce") media = "@media (prefers-reduced-motion: reduce)";
      else if (v === "print") media = "@media print";
      else if (v === "group-hover") sel = `.group:hover ${sel}`;
      else if (PSEUDO[v]) sel += PSEUDO[v];
      else sel += `:${v}`;
    }
    const key = `${media}|${sel}`;
    const decls = css.split(";").map((d) => d.trim() + (important ? " !important" : "")).filter(Boolean);
    rules.set(key, [...(rules.get(key) ?? []), ...decls]);
  }
  const out: string[] = [];
  const order = [...rules.entries()].sort(([a], [b]) => (a.split("|")[0] ? 1 : 0) - (b.split("|")[0] ? 1 : 0));
  for (const [key, decls] of order) {
    const [media, sel] = key.split("|");
    const block = `${sel} {\n${decls.map((d) => `  ${d};`).join("\n")}\n}`;
    out.push(media ? `${media} {\n${block.replace(/^/gm, "  ")}\n}` : block);
  }
  return { css: out.join("\n\n"), unknown };
}

/* ───── CSS → Tailwind ───── */
let REVERSE: Map<string, string> | null = null;
function reverse() {
  if (REVERSE) return REVERSE;
  const map = new Map<string, string>();
  const add = (cls: string) => {
    const css = utilityToCss(cls);
    if (!css) return;
    const k = css.split(";").map((d) => d.trim().replace(/\s+/g, " ")).filter(Boolean).sort().join(";");
    if (!map.has(k)) map.set(k, cls);
  };
  Object.keys(STATIC).forEach(add);
  for (const k of Object.keys(SPACING).concat(Object.keys(FRACTIONS), ["auto"])) {
    for (const p of ["p", "px", "py", "pt", "pr", "pb", "pl", "m", "mx", "my", "mt", "mr", "mb", "ml", "gap", "gap-x", "gap-y", "w", "h", "min-h", "min-w", "max-h", "top", "right", "bottom", "left", "inset"]) add(`${p}-${k}`);
  }
  Object.keys(MAXW).forEach((k) => add(`max-w-${k}`));
  Object.keys(FONT_SIZE).forEach((k) => {
    add(`text-${k}`);
    if (!map.has(`font-size: ${FONT_SIZE[k][0]}`)) map.set(`font-size: ${FONT_SIZE[k][0]}`, `text-${k}`);
  });
  Object.keys(WEIGHT).forEach((k) => add(`font-${k}`));
  Object.keys(LEADING).forEach((k) => add(`leading-${k}`));
  Object.keys(TRACKING).forEach((k) => add(`tracking-${k}`));
  Object.keys(RADIUS).forEach((k) => add(k ? `rounded-${k}` : "rounded"));
  Object.keys(SHADOW).forEach((k) => add(k ? `shadow-${k}` : "shadow"));
  ["0", "2", "4", "8", ""].forEach((w) => ["", "-x", "-y", "-t", "-r", "-b", "-l"].forEach((s) => add(`border${s}${w ? "-" + w : ""}`)));
  for (let i = 0; i <= 100; i += 5) add(`opacity-${i}`);
  [0, 10, 20, 30, 40, 50].forEach((z) => add(`z-${z}`));
  [75, 100, 150, 200, 300, 500, 700, 1000].forEach((d) => add(`duration-${d}`));
  for (let i = 1; i <= 12; i++) add(`grid-cols-${i}`), add(`col-span-${i}`);
  for (const c of Object.keys(COLORS)) for (const p of ["text", "bg", "border", "fill", "stroke", "outline", "accent"]) add(`${p}-${c}`);
  REVERSE = map;
  return map;
}

function normColor(v: string) {
  const s = v.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(s)) return "#" + s.slice(1).split("").map((c) => c + c).join("");
  return s;
}

function expandShorthand(prop: string, value: string): [string, string][] {
  if (prop === "padding" || prop === "margin") {
    const p = value.split(/\s+/);
    const [t, r, b, l] = p.length === 1 ? [p[0], p[0], p[0], p[0]] : p.length === 2 ? [p[0], p[1], p[0], p[1]] : p.length === 3 ? [p[0], p[1], p[2], p[1]] : p;
    if (t === r && r === b && b === l) return [[prop, t]];
    return [[`${prop}-top`, t], [`${prop}-right`, r], [`${prop}-bottom`, b], [`${prop}-left`, l]];
  }
  if (prop === "border-radius" && value.split(/\s+/).length === 1) return [[prop, value]];
  return [[prop, value]];
}

function toRem(v: string) {
  if (v.trim() === "0") return "0px";
  return v.replace(/(-?\d*\.?\d+)px\b/g, (_, n) => (+n === 0 ? "0px" : +n === 1 ? "1px" : `${+n / 16}rem`));
}

export function cssToTailwind(css: string) {
  const map = reverse();
  const results: { selector: string; classes: string[]; unmatched: string[] }[] = [];
  const blocks = css.includes("{") ? [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]] as const) : [["(declarations)", css] as const];
  for (const [selector, body] of blocks) {
    let decls: [string, string][] = body
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => [d.slice(0, d.indexOf(":")).trim().toLowerCase(), d.slice(d.indexOf(":") + 1).trim().replace(/\s*!important$/, "")] as [string, string])
      .flatMap(([p, v]) => expandShorthand(p, v));
    // merge x/y pairs
    for (const prop of ["padding", "margin"]) {
      const g = (s: string) => decls.find(([p]) => p === `${prop}-${s}`)?.[1];
      if (g("left") && g("left") === g("right")) decls = [...decls.filter(([p]) => p !== `${prop}-left` && p !== `${prop}-right`), [`__${prop}-x`, g("left")!]];
      if (g("top") && g("top") === g("bottom")) decls = [...decls.filter(([p]) => p !== `${prop}-top` && p !== `${prop}-bottom`), [`__${prop}-y`, g("top")!]];
    }
    const classes: string[] = [];
    const unmatched: string[] = [];
    // multi-declaration utilities first (e.g. truncate, text-lg with line-height)
    const all = decls.map(([p, v]) => `${p}: ${toRem(normColor(v))}`);
    const used = new Set<number>();
    for (const [key, cls] of map) {
      const parts = key.split(";");
      if (parts.length < 2) continue;
      const idx = parts.map((p) => all.findIndex((a, i) => !used.has(i) && a === p));
      if (idx.every((i) => i >= 0)) {
        idx.forEach((i) => used.add(i));
        classes.push(cls);
      }
    }
    decls.forEach(([p, v], i) => {
      if (used.has(i)) return;
      if (p.startsWith("__")) {
        const [, prop, axis] = p.match(/^__(padding|margin)-([xy])$/)!;
        const single = map.get(`${prop}-${axis === "x" ? "left" : "top"}: ${toRem(v)}`);
        const base = single?.replace(/^(p|m)[tl]-/, "");
        classes.push(base ? `${prop[0]}${axis}-${base}` : `${prop[0]}${axis}-[${v.replace(/\s/g, "_")}]`);
        return;
      }
      const key = `${p}: ${toRem(normColor(v))}`;
      const hit = map.get(key) ?? map.get(`${p}: ${normColor(v)}`);
      if (hit) classes.push(hit);
      else {
        const short: Record<string, string> = { width: "w", height: "h", "max-width": "max-w", "min-height": "min-h", "font-size": "text", color: "text", "background-color": "bg", "border-color": "border", "border-radius": "rounded", gap: "gap", "z-index": "z", "padding-top": "pt", "padding-bottom": "pb", "padding-left": "pl", "padding-right": "pr", "margin-top": "mt", "margin-bottom": "mb", "margin-left": "ml", "margin-right": "mr", padding: "p", margin: "m", top: "top", left: "left", right: "right", bottom: "bottom", "line-height": "leading", "letter-spacing": "tracking", "grid-template-columns": "grid-cols", "box-shadow": "shadow", opacity: "opacity" };
        if (short[p]) classes.push(`${short[p]}-[${v.replace(/\s+/g, "_")}]`);
        else {
          classes.push(`[${p}:${v.replace(/\s+/g, "_")}]`);
          unmatched.push(`${p}: ${v}`);
        }
      }
    });
    results.push({ selector, classes, unmatched });
  }
  return results;
}
