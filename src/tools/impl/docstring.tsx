"use client";

import { useCallback, useState } from "react";
import { Segmented, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

type Lang = "ts" | "py" | "java";
const SAMPLES: Record<Lang, string> = {
  ts: `export async function fetchUser(id: string, opts: { cache?: boolean } = {}): Promise<User | null> {
  return null;
}

export const formatBytes = (bytes: number, decimals = 2): string => {
  return "";
};

class OrderService {
  constructor(private readonly db: Database) {}

  async createOrder(customerId: number, items: LineItem[], coupon?: string): Promise<Order> {
    throw new Error("not implemented");
  }
}

function isEmail(value) {
  return /@/.test(value);
}`,
  py: `def fetch_user(user_id: str, *, cache: bool = True) -> Optional[User]:
    return None

async def create_order(customer_id: int, items: list[LineItem], coupon: str | None = None) -> Order:
    raise NotImplementedError

class Cache:
    def get(self, key: str, default=None):
        pass

def is_email(value):
    return "@" in value`,
  java: `public class OrderService {
    public Order createOrder(long customerId, List<LineItem> items, String coupon) throws ValidationException {
        return null;
    }

    private static boolean isEmail(String value) {
        return value.contains("@");
    }

    public void close() {}
}`,
};

/** Split a parameter list on top-level commas. */
function splitParams(s: string) {
  const out: string[] = [];
  let depth = 0, cur = "", str: string | null = null;
  for (const c of s) {
    if (str) { cur += c; if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === "`") { str = c; cur += c; continue; }
    if ("<([{".includes(c)) depth++;
    if (">)]}".includes(c)) depth--;
    if (c === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** "fetchUser" / "fetch_user" → "Fetch user." */
function sentence(name: string) {
  const words = name.replace(/^_+/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase().trim();
  const verbs: Record<string, string> = { get: "Gets", set: "Sets", is: "Checks whether", has: "Checks whether it has", create: "Creates", fetch: "Fetches", update: "Updates", delete: "Deletes", remove: "Removes", format: "Formats", parse: "Parses", load: "Loads", save: "Saves", build: "Builds", find: "Finds", validate: "Validates", to: "Converts to", handle: "Handles", render: "Renders", init: "Initialises", close: "Closes", compute: "Computes", calculate: "Calculates" };
  const [first, ...rest] = words.split(" ");
  return `${verbs[first] ?? first[0]?.toUpperCase() + first.slice(1)} ${rest.join(" ") || (verbs[first] ? "the value" : "")}`.trim() + ".";
}
const describe = (n: string) => `The ${n.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase()}.`;

function tsDoc(input: string, todo: boolean, types: boolean) {
  const re = /^([ \t]*)((?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)\s*(?:<[^>]*>)?\s*\(([^)]*)\)\s*(?::\s*([^{=]+?))?\s*\{|(?:export\s+)?const\s+(\w+)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*(?::\s*([^=]+?))?\s*=>|(?:(?:public|private|protected|static|async|readonly)\s+)*(?!if|for|while|switch|catch|return)(\w+)\s*\(([^)]*)\)\s*(?::\s*([^{]+?))?\s*\{)/gm;
  let count = 0;
  const out = input.replace(re, (all, indent: string, _decl, fName, fParams, fRet, cName, cParams, cRet, mName, mParams, mRet, offset: number) => {
    const name = fName ?? cName ?? mName;
    if (!name || name === "constructor" && !(mParams ?? "").trim()) return all;
    const before = input.slice(0, offset).trimEnd();
    if (before.endsWith("*/")) return all;
    const params = splitParams(fParams ?? cParams ?? mParams ?? "").filter((p) => p && !/^(private|public|protected|readonly)\s/.test(p) || name === "constructor");
    const ret = (fRet ?? cRet ?? mRet ?? "").trim();
    const lines = [`/**`, ` * ${todo ? "TODO: " : ""}${name === "constructor" ? "Creates a new instance." : sentence(name)}`];
    if (params.length) lines.push(` *`);
    for (const p of params) {
      const m = /^(?:(?:private|public|protected|readonly)\s+)*(\.\.\.)?(\{[^}]*\}|\[[^\]]*\]|\w+)(\?)?\s*(?::\s*([^=]+?))?\s*(?:=\s*(.+))?$/.exec(p);
      if (!m) continue;
      const pname = m[2].startsWith("{") || m[2].startsWith("[") ? "options" : m[2];
      const t = m[4]?.trim() ?? (m[5] ? (/^["'`]/.test(m[5]) ? "string" : /^\d/.test(m[5]) ? "number" : /^(true|false)$/.test(m[5]) ? "boolean" : "*") : "*");
      const opt = m[3] || m[5];
      lines.push(` * @param ${types ? `{${m[1] ?? ""}${t}${opt && !m[5] ? "=" : ""}} ` : ""}${opt ? `[${pname}${m[5] ? `=${m[5].trim()}` : ""}]` : pname} ${describe(pname)}`);
    }
    if (ret && !/^(void|Promise<void>)$/.test(ret) && name !== "constructor") lines.push(` * @returns ${types ? `{${ret}} ` : ""}${/^Promise</.test(ret) ? "A promise resolving to the result." : "The result."}`);
    const body = input.slice(offset + all.length).split(new RegExp(`\\n${indent}\\}`))[0];
    if (!all.trimEnd().endsWith("{}") && /throw new/.test(body)) lines.push(` * @throws {Error} When the operation fails.`);
    lines.push(` */`);
    count++;
    return lines.map((l) => indent + l).join("\n") + "\n" + all;
  });
  return { out, count };
}

function pyDoc(input: string, todo: boolean, style: "google" | "numpy") {
  let count = 0;
  const out = input.replace(/^([ \t]*)((?:async\s+)?def\s+(\w+)\s*\(([\s\S]*?)\)\s*(?:->\s*([^:]+))?:[ \t]*\n)(?![ \t]*(?:"""|'''|r"""))/gm, (all, indent: string, head: string, name: string, params: string, ret?: string) => {
    const ps = splitParams(params).filter((p) => p && !/^(self|cls|\*|\/)$/.test(p));
    const inner = indent + "    ";
    const lines = [`"""${todo ? "TODO: " : ""}${sentence(name)}`];
    const parsed = ps.map((p) => { const m = /^(\*{0,2})(\w+)\s*(?::\s*([^=]+?))?\s*(?:=\s*(.+))?$/.exec(p.trim()); return m ? { n: m[1] + m[2], t: m[3]?.trim() ?? (m[4] ? (/^["']/.test(m[4]) ? "str" : /^\d+$/.test(m[4]) ? "int" : /^(True|False)$/.test(m[4]) ? "bool" : m[4] === "None" ? "optional" : "") : ""), d: m[4] } : null; }).filter(Boolean) as { n: string; t: string; d?: string }[];
    if (style === "google") {
      if (parsed.length) lines.push("", "Args:", ...parsed.map((p) => `    ${p.n}${p.t ? ` (${p.t}${p.d && p.t !== "optional" ? ", optional" : ""})` : ""}: ${describe(p.n.replace(/\*/g, ""))}${p.d ? ` Defaults to ${p.d}.` : ""}`));
      if (ret && ret.trim() !== "None") lines.push("", "Returns:", `    ${ret.trim()}: The result.`);
    } else {
      if (parsed.length) lines.push("", "Parameters", "----------", ...parsed.flatMap((p) => [`${p.n}${p.t ? ` : ${p.t}${p.d ? ", optional" : ""}` : ""}`, `    ${describe(p.n.replace(/\*/g, ""))}${p.d ? ` Default is ${p.d}.` : ""}`]));
      if (ret && ret.trim() !== "None") lines.push("", "Returns", "-------", ret.trim(), "    The result.");
    }
    lines.push(`"""`);
    count++;
    return indent + head + lines.map((l) => (l ? inner + l : "")).join("\n") + "\n";
  });
  return { out, count };
}

function javaDoc(input: string, todo: boolean) {
  let count = 0;
  const out = input.replace(/^([ \t]*)((?:(?:public|private|protected|static|final|abstract|synchronized|default)\s+)*(?:<[^>]+>\s+)?([\w<>[\],.? ]+?)\s+(\w+)\s*\(([^)]*)\)\s*(?:throws\s+([\w., ]+))?\s*\{)/gm, (all, indent: string, _d, ret: string, name: string, params: string, throws?: string, offset?: number) => {
    if (/^(if|for|while|switch|catch|return|new|else)$/.test(name) || /\b(class|interface|enum)\b/.test(ret)) return all;
    if (input.slice(0, offset).trimEnd().endsWith("*/") || /@\w+\s*$/.test(input.slice(0, offset).trimEnd())) return all;
    const ps = splitParams(params).map((p) => p.replace(/@\w+\s+/g, "").trim().split(/\s+/).pop()!).filter(Boolean);
    const lines = ["/**", ` * ${todo ? "TODO: " : ""}${sentence(name)}`];
    if (ps.length || ret.trim() !== "void" || throws) lines.push(" *");
    ps.forEach((p) => lines.push(` * @param ${p} ${describe(p)}`));
    if (ret.trim() !== "void") lines.push(` * @return the ${ret.trim().replace(/<.*/, "").toLowerCase()} result`);
    throws?.split(",").forEach((t) => lines.push(` * @throws ${t.trim()} if the operation fails`));
    lines.push(" */");
    count++;
    return lines.map((l) => indent + l).join("\n") + "\n" + all;
  });
  return { out, count };
}

export default function Docstring() {
  const [lang, setLang] = useState<Lang>("ts");
  const [todo, setTodo] = useState(false);
  const [types, setTypes] = useState(false);
  const [pyStyle, setPyStyle] = useState<"google" | "numpy">("google");
  const run = useCallback((input: string) => {
    const r = lang === "ts" ? tsDoc(input, todo, types) : lang === "py" ? pyDoc(input, todo, pyStyle) : javaDoc(input, todo);
    return { output: r.out, note: { kind: r.count ? "ok" : "info", text: r.count ? `Added ${r.count} doc comment${r.count > 1 ? "s" : ""}. Review the generated descriptions; they're a starting point.` : "No undocumented functions found." } } as const;
  }, [lang, todo, types, pyStyle]);
  return (
    <div key={lang}>
      <Transform id={`docstring-${lang}`} sample={SAMPLES[lang]} run={run} inputLang={lang === "py" ? "python" : lang === "java" ? "java" : "typescript"} outputLang={lang === "py" ? "python" : lang === "java" ? "java" : "typescript"}
        options={<>
          <Segmented value={lang} onChange={setLang} size="sm" options={[["ts", "JSDoc / TSDoc"], ["py", "Python docstrings"], ["java", "Javadoc"]]} />
          {lang === "ts" && <Toggle checked={types} onChange={setTypes} label="Include {types} (plain JS)" />}
          {lang === "py" && <Segmented value={pyStyle} onChange={setPyStyle} size="sm" options={[["google", "Google"], ["numpy", "NumPy"]]} />}
          <Toggle checked={todo} onChange={setTodo} label="Prefix TODO" />
        </>} />
    </div>
  );
}
