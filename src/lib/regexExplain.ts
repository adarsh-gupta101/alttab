export interface RxToken {
  text: string;
  desc: string;
  depth: number;
  kind: "group" | "class" | "quant" | "anchor" | "escape" | "literal" | "alt" | "end";
}

const ESC: Record<string, string> = {
  d: "a digit (0-9)", D: "any non-digit", w: "a word character (letter, digit or _)", W: "any non-word character",
  s: "whitespace (space, tab, newline…)", S: "any non-whitespace", b: "a word boundary", B: "a non-word-boundary",
  n: "a newline", r: "a carriage return", t: "a tab", f: "a form feed", v: "a vertical tab", 0: "a NUL character",
  A: "start of input", Z: "end of input", z: "end of input",
};

function quantDesc(q: string): string {
  const lazy = q.length > 1 && q.endsWith("?") && q !== "?" ? " (lazy: as few as possible)" : q.endsWith("+") && q.length > 1 ? " (possessive)" : "";
  const base = lazy ? q.slice(0, -1) : q;
  if (base === "*") return "zero or more times" + lazy;
  if (base === "+") return "one or more times" + lazy;
  if (base === "?") return "optional (zero or one time)" + lazy;
  const m = base.match(/^\{(\d*)(,?)(\d*)\}$/);
  if (m) {
    const [, a, comma, b] = m;
    if (!comma) return `exactly ${a} times` + lazy;
    if (!b) return `${a} or more times` + lazy;
    return `between ${a || 0} and ${b} times` + lazy;
  }
  return q;
}

function classDesc(body: string): string {
  const neg = body.startsWith("^");
  const inner = neg ? body.slice(1) : body;
  const parts: string[] = [];
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (c === "\\" && i + 1 < inner.length) {
      const e = inner[++i];
      parts.push(ESC[e] ? ESC[e].replace(/^an? /, "") : `“${e}”`);
    } else if (inner[i + 1] === "-" && i + 2 < inner.length && inner[i + 2] !== "]") {
      parts.push(`${c}–${inner[i + 2]}`);
      i += 2;
    } else parts.push(`“${c}”`);
  }
  return (neg ? "any character except " : "one of: ") + parts.join(", ");
}

/** Turn a pattern into a flat list of described tokens (depth = group nesting). */
export function explainRegex(src: string): RxToken[] {
  const out: RxToken[] = [];
  let depth = 0;
  let i = 0;
  let groupNo = 0;
  const push = (text: string, desc: string, kind: RxToken["kind"], d = depth) => out.push({ text, desc, kind, depth: d });

  while (i < src.length) {
    const c = src[i];
    if (c === "\\") {
      const n = src[i + 1] ?? "";
      if (/[1-9]/.test(n)) {
        const m = src.slice(i + 1).match(/^\d+/)![0];
        push("\\" + m, `the same text captured by group #${m}`, "escape");
        i += 1 + m.length;
      } else if (n === "k" && src[i + 2] === "<") {
        const end = src.indexOf(">", i);
        const name = src.slice(i + 3, end);
        push(src.slice(i, end + 1), `the same text captured by group “${name}”`, "escape");
        i = end + 1;
      } else if (n === "x") {
        push(src.slice(i, i + 4), `the character with hex code ${src.slice(i + 2, i + 4)}`, "escape");
        i += 4;
      } else if (n === "u") {
        const braced = src[i + 2] === "{";
        const len = braced ? src.indexOf("}", i) - i + 1 : 6;
        push(src.slice(i, i + len), `the Unicode character ${src.slice(i, i + len)}`, "escape");
        i += len;
      } else if ((n === "p" || n === "P") && src[i + 2] === "{") {
        const end = src.indexOf("}", i);
        push(src.slice(i, end + 1), `${n === "P" ? "not " : ""}a character in Unicode class ${src.slice(i + 3, end)}`, "escape");
        i = end + 1;
      } else {
        push("\\" + n, ESC[n] ?? `a literal “${n}”`, ESC[n] && /[bBAZz]/.test(n) ? "anchor" : "escape");
        i += 2;
      }
    } else if (c === "[") {
      let j = i + 1;
      if (src[j] === "^") j++;
      if (src[j] === "]") j++;
      while (j < src.length && src[j] !== "]") j += src[j] === "\\" ? 2 : 1;
      push(src.slice(i, j + 1), classDesc(src.slice(i + 1, j)), "class");
      i = j + 1;
    } else if (c === "(") {
      let text = "(";
      let desc: string;
      const rest = src.slice(i);
      let m: RegExpMatchArray | null;
      if (rest.startsWith("(?:")) { text = "(?:"; desc = "Group (not captured):"; }
      else if (rest.startsWith("(?=")) { text = "(?="; desc = "Look ahead: followed by…"; }
      else if (rest.startsWith("(?!")) { text = "(?!"; desc = "Negative look ahead: NOT followed by…"; }
      else if (rest.startsWith("(?<=")) { text = "(?<="; desc = "Look behind: preceded by…"; }
      else if (rest.startsWith("(?<!")) { text = "(?<!"; desc = "Negative look behind: NOT preceded by…"; }
      else if ((m = rest.match(/^\(\?P?<([A-Za-z_]\w*)>/))) { text = m[0]; groupNo++; desc = `Capture group #${groupNo} named “${m[1]}”:`; }
      else if ((m = rest.match(/^\(\?([imsx]+)\)/))) { push(m[0], `Turn on flags: ${m[1]}`, "group"); i += m[0].length; continue; }
      else { groupNo++; desc = `Capture group #${groupNo}:`; }
      push(text, desc, "group");
      depth++;
      i += text.length;
    } else if (c === ")") {
      depth = Math.max(0, depth - 1);
      push(")", "end of group", "end");
      i++;
    } else if (c === "|") {
      push("|", "OR", "alt", Math.max(0, depth));
      i++;
    } else if (c === "^") {
      push("^", "start of the line/string", "anchor");
      i++;
    } else if (c === "$") {
      push("$", "end of the line/string", "anchor");
      i++;
    } else if (c === ".") {
      push(".", "any character (except newline unless the s flag is on)", "escape");
      i++;
    } else if (/[*+?{]/.test(c)) {
      const m = src.slice(i).match(/^(\*|\+|\?|\{\d*,?\d*\})[?+]?/);
      if (m && out.length) {
        const prev = out[out.length - 1];
        const q = m[0];
        push(q, `↳ ${quantDesc(q)}`, "quant", prev.kind === "end" ? prev.depth : depth);
        i += q.length;
      } else {
        push(c, `a literal “${c}”`, "literal");
        i++;
      }
    } else {
      // merge plain literals, but leave the last char alone if a quantifier follows it
      let j = i;
      while (j < src.length && !/[\\[\]()|^$.*+?{]/.test(src[j])) j++;
      if (j < src.length && /[*+?{]/.test(src[j]) && j - i > 1) j--;
      const lit = src.slice(i, Math.max(j, i + 1));
      push(lit, lit.length === 1 ? `the character “${lit}”` : `the text “${lit}”`, "literal");
      i += lit.length;
    }
  }
  return out;
}

/** Light translation of common Python/Java/PCRE syntax into JavaScript. */
export function toJsPattern(src: string, flavor: string): { pattern: string; flags: string; notes: string[] } {
  let p = src;
  let flags = "";
  const notes: string[] = [];
  if (flavor !== "js") {
    if (/\(\?P<(\w+)>/.test(p)) { p = p.replace(/\(\?P<(\w+)>/g, "(?<$1>"); notes.push("(?P<name>) → (?<name>)"); }
    if (/\(\?P=(\w+)\)/.test(p)) { p = p.replace(/\(\?P=(\w+)\)/g, "\\k<$1>"); notes.push("(?P=name) → \\k<name>"); }
    const lead = p.match(/^\(\?([imsx]+)\)/);
    if (lead) { flags = lead[1].replace("x", ""); p = p.slice(lead[0].length); notes.push(`leading (?${lead[1]}) → flags`); }
    if (/\\A/.test(p)) { p = p.replace(/\\A/g, "^"); notes.push("\\A → ^"); }
    if (/\\[Zz]/.test(p)) { p = p.replace(/\\[Zz]/g, "$"); notes.push("\\Z → $"); }
    if (/[*+?}]\+/.test(p)) { p = p.replace(/([*+?}])\+/g, "$1"); notes.push("possessive quantifiers treated as greedy"); }
  }
  return { pattern: p, flags, notes };
}
