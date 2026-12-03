/* Every formatter, loaded lazily so each page only pulls what it needs. */

export type FmtLang =
  | "xml" | "html" | "css" | "scss" | "less" | "javascript" | "typescript" | "tsx" | "yaml" | "toml" | "graphql" | "markdown"
  | "java" | "python" | "go" | "php" | "c" | "cpp" | "csharp" | "shell" | "dockerfile" | "proto" | "nginx" | "hcl";

export interface FmtOpts {
  indent: number;
  useTabs?: boolean;
  printWidth?: number;
  singleQuote?: boolean;
  semi?: boolean;
  style?: string; // clang-format style
}

async function prettier(code: string, parser: string, o: FmtOpts, extra: Record<string, unknown> = {}) {
  const p = await import("prettier/standalone");
  const plugins: unknown[] = [];
  if (["babel", "typescript", "babel-ts"].includes(parser)) {
    // Keep each import() path a string literal: webpack can't bundle modules chosen by an expression.
    plugins.push(await import("prettier/plugins/estree"), parser === "typescript" ? await import("prettier/plugins/typescript") : await import("prettier/plugins/babel"));
  } else if (["css", "scss", "less"].includes(parser)) plugins.push(await import("prettier/plugins/postcss"));
  else if (parser === "html") plugins.push(await import("prettier/plugins/html"), await import("prettier/plugins/postcss"), await import("prettier/plugins/babel"), await import("prettier/plugins/estree"));
  else if (parser === "yaml") plugins.push(await import("prettier/plugins/yaml"));
  else if (parser === "graphql") plugins.push(await import("prettier/plugins/graphql"));
  else if (parser === "markdown") plugins.push(await import("prettier/plugins/markdown"));
  else if (parser === "php") plugins.push((await import("@prettier/plugin-php/standalone")).default ?? (await import("@prettier/plugin-php/standalone")));
  else if (parser === "xml") plugins.push((await import("@prettier/plugin-xml")).default);
  return p.format(code, {
    parser,
    plugins: plugins as never[],
    tabWidth: o.indent,
    useTabs: o.useTabs,
    printWidth: o.printWidth ?? 100,
    singleQuote: o.singleQuote,
    semi: o.semi ?? true,
    ...extra,
  });
}

const indentStr = (o: FmtOpts) => (o.useTabs ? "\t" : " ".repeat(o.indent));

/** Brace-based formatter for nginx.conf and HCL / Terraform. */
function braceFormat(code: string, o: FmtOpts, hcl = false) {
  const out: string[] = [];
  let depth = 0;
  let blank = 0;
  for (const raw of code.replace(/\r/g, "").split("\n")) {
    let line = raw.trim();
    if (!line) {
      if (++blank <= 1 && out.length) out.push("");
      continue;
    }
    blank = 0;
    if (!hcl) line = line.replace(/\s+/g, " ").replace(/\s*;\s*$/, ";");
    const opens = (line.match(/[{[(]/g) ?? []).length;
    const closes = (line.match(/[}\])]/g) ?? []).length;
    const lead = line.match(/^[}\])]+/)?.[0].length ?? 0;
    depth = Math.max(0, depth - lead);
    out.push(indentStr(o).repeat(depth) + line);
    depth = Math.max(0, depth + opens - (closes - lead));
  }
  if (hcl) return alignHclEquals(out).join("\n").trim() + "\n";
  return out.join("\n").trim() + "\n";
}

/** terraform fmt aligns "=" within consecutive attribute lines at the same depth. */
function alignHclEquals(lines: string[]) {
  const res = [...lines];
  let i = 0;
  while (i < res.length) {
    const m = res[i].match(/^(\s*)([\w.-]+|"[^"]+")\s*=\s*(.*)$/);
    if (!m) { i++; continue; }
    let j = i;
    const group: RegExpMatchArray[] = [];
    while (j < res.length) {
      const mm = res[j].match(/^(\s*)([\w.-]+|"[^"]+")\s*=\s*(.*)$/);
      if (!mm || mm[1] !== m[1]) break;
      group.push(mm);
      j++;
    }
    const w = Math.max(...group.map((g) => g[2].length));
    group.forEach((g, k) => (res[i + k] = `${g[1]}${g[2].padEnd(w)} = ${g[3]}`));
    i = j;
  }
  return res;
}

function dockerfileFormat(code: string, o: FmtOpts) {
  const out: string[] = [];
  const lines = code.replace(/\r/g, "").split("\n");
  let cont = false;
  for (const raw of lines) {
    const t = raw.trim();
    if (!t) {
      if (out.length && out[out.length - 1] !== "") out.push("");
      cont = false;
      continue;
    }
    if (cont) out.push(indentStr(o) + t.replace(/\s+\\$/, " \\"));
    else if (t.startsWith("#")) out.push(t);
    else {
      const m = t.match(/^(\w+)\s+([\s\S]*)$/);
      out.push(m ? `${m[1].toUpperCase()} ${m[2].replace(/\s+\\$/, " \\")}` : t.toUpperCase());
    }
    cont = t.endsWith("\\");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function xmlMinify(code: string) {
  return code.replace(/<!--[\s\S]*?-->/g, "").replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim();
}

function htmlMinify(code: string) {
  const keep: string[] = [];
  const s = code.replace(/<(pre|textarea|script|style)\b[\s\S]*?<\/\1>/gi, (m) => {
    keep.push(m);
    return `\u0000${keep.length - 1}\u0000`;
  });
  return s
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, "")
    .replace(/\s+/g, " ")
    .replace(/>\s+</g, "><")
    .replace(/\s+(\/?>)/g, "$1")
    .replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i])
    .trim();
}

let clangReady: Promise<typeof import("@wasm-fmt/clang-format/web")> | null = null;
async function clang(code: string, file: string, style: string, indent: number) {
  clangReady ??= import("@wasm-fmt/clang-format/web").then(async (m) => {
    await m.default();
    return m;
  });
  const m = await clangReady;
  const st = `{BasedOnStyle: ${style}, IndentWidth: ${indent}}`;
  return m.format(code, file, st);
}

export async function formatCode(lang: FmtLang, code: string, o: FmtOpts, minify = false): Promise<string> {
  if (minify) {
    switch (lang) {
      case "xml": return xmlMinify(code);
      case "html": return htmlMinify(code);
      case "css": case "scss": case "less": {
        const csso = await import("csso");
        return csso.minify(code).css;
      }
      case "javascript": {
        const { minify: terser } = await import("terser");
        const r = await terser(code, { compress: true, mangle: true });
        return r.code ?? "";
      }
    }
  }
  switch (lang) {
    case "javascript": return prettier(code, "babel", o);
    case "typescript": return prettier(code, "typescript", o);
    case "tsx": return prettier(code, "typescript", o);
    case "css": case "scss": case "less": case "yaml": case "graphql": case "markdown": case "html": return prettier(code, lang, o);
    // explicit phpVersion: the default "auto" makes the plugin read composer.json from disk (fs), which fails in the browser
    case "php": return prettier(code, "php", o, { phpVersion: "8.4" });
    case "xml": return prettier(code, "xml", o, { xmlWhitespaceSensitivity: "ignore" });
    case "toml": {
      const { formatToml } = await import("./tomlFmt");
      return formatToml(code, indentStr(o));
    }
    case "python": {
      const m = await import("@wasm-fmt/ruff_fmt/web");
      await m.default();
      return m.format(code, undefined, { indent_width: o.indent, line_width: o.printWidth ?? 88, quote_style: o.singleQuote ? "single" : "double" } as never);
    }
    case "go": {
      const m = await import("@wasm-fmt/gofmt/web");
      await m.default();
      return m.format(code);
    }
    case "shell": {
      const m = await import("@wasm-fmt/shfmt/web");
      await m.default();
      return m.format(code, "script.sh", { indent: o.useTabs ? 0 : o.indent } as never);
    }
    case "java": return clang(code, "Main.java", o.style ?? "Google", o.indent);
    case "c": return clang(code, "main.c", o.style ?? "LLVM", o.indent);
    case "cpp": return clang(code, "main.cpp", o.style ?? "Google", o.indent);
    case "csharp": return clang(code, "Program.cs", o.style ?? "Microsoft", o.indent);
    case "proto": return clang(code, "schema.proto", o.style ?? "Google", o.indent);
    case "dockerfile": return dockerfileFormat(code, o);
    case "nginx": return braceFormat(code, o);
    case "hcl": return braceFormat(code, o, true);
  }
}
