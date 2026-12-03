"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { pascal } from "@/lib/jsonTypes";
import { Select, TextInput, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

type Mode = "html" | "svg" | "native";

const HTML = `<div class="card" style="padding: 16px; border-radius: 8px; background-color: #fff">
  <!-- header -->
  <label for="email" class="label">Email</label>
  <input type="email" id="email" class="input" autofocus required tabindex="1">
  <img src="/logo.png" alt="Logo" width="32">
  <button class="btn btn-primary" onclick="submit()" disabled>Send</button>
  <br>
  <svg viewBox="0 0 24 24" stroke-width="2" fill-rule="evenodd"><path d="M4 12h16"/></svg>
</div>`;
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon">
  <circle cx="12" cy="12" r="10"/>
  <path d="M12 8v4l3 3"/>
</svg>`;

const ATTR: Record<string, string> = {
  class: "className", for: "htmlFor", tabindex: "tabIndex", readonly: "readOnly", maxlength: "maxLength", minlength: "minLength", colspan: "colSpan", rowspan: "rowSpan",
  autofocus: "autoFocus", autocomplete: "autoComplete", autoplay: "autoPlay", contenteditable: "contentEditable", crossorigin: "crossOrigin", enctype: "encType",
  frameborder: "frameBorder", allowfullscreen: "allowFullScreen", spellcheck: "spellCheck", srcset: "srcSet", usemap: "useMap", novalidate: "noValidate",
  "accept-charset": "acceptCharset", "http-equiv": "httpEquiv", datetime: "dateTime", cellpadding: "cellPadding", cellspacing: "cellSpacing", inputmode: "inputMode",
  "xlink:href": "xlinkHref", "xml:space": "xmlSpace", "xmlns:xlink": "xmlnsXlink", viewbox: "viewBox", formaction: "formAction",
};
const BOOL = new Set(["disabled", "checked", "required", "autofocus", "readonly", "multiple", "selected", "hidden", "novalidate", "allowfullscreen", "autoplay", "controls", "loop", "muted", "open", "default", "async", "defer"]);
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

const camel = (s: string) => s.replace(/[-:]([a-z])/g, (_, c) => c.toUpperCase());

function styleObj(css: string, native: boolean) {
  const decls = css.split(";").map((d) => d.trim()).filter(Boolean).map((d) => {
    const i = d.indexOf(":");
    const k = camel(d.slice(0, i).trim().replace(/^-ms-/, "ms-"));
    let v: string = d.slice(i + 1).trim();
    const num = v.match(/^(-?\d+(?:\.\d+)?)(px)?$/);
    if (num && (native || num[2])) v = num[1];
    else v = JSON.stringify(v);
    return `${k}: ${v}`;
  });
  return `{{ ${decls.join(", ")} }}`;
}

function convertNode(node: Node, depth: number, mode: Mode, ind: string): string {
  const pad = ind.repeat(depth);
  if (node.nodeType === Node.TEXT_NODE) {
    const t = (node.textContent ?? "").replace(/\s+/g, " ");
    if (!t.trim()) return "";
    return pad + t.trim().replace(/[{}]/g, (c) => `{"${c}"}`).replace(/</g, "&lt;") + "\n";
  }
  if (node.nodeType === Node.COMMENT_NODE) return `${pad}{/* ${(node.textContent ?? "").trim()} */}\n`;
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as Element;
  let tag = el.tagName.includes(":") ? el.tagName : el.namespaceURI === "http://www.w3.org/2000/svg" ? el.localName : el.tagName.toLowerCase();
  if (mode === "native") tag = pascal(tag === "svg" ? "svg" : tag);
  const attrs: string[] = [];
  for (const a of Array.from(el.attributes)) {
    const name = a.name;
    if (mode !== "html" && (name === "xmlns" || name === "xmlns:xlink")) continue;
    if (mode === "native" && name === "class") continue;
    if (name === "style") {
      attrs.push(`style=${styleObj(a.value, mode === "native")}`);
      continue;
    }
    if (/^on[a-z]+$/.test(name)) {
      attrs.push(`${"on" + name[2].toUpperCase() + name.slice(3)}={() => { ${a.value.replace(/;$/, "")} }}`);
      continue;
    }
    const jsxName = name.startsWith("data-") || name.startsWith("aria-") ? name : ATTR[name] ?? (name.includes("-") || name.includes(":") ? camel(name) : name);
    if (BOOL.has(name) && (a.value === "" || a.value === name)) attrs.push(jsxName);
    else if (mode !== "html" && /^-?\d+(\.\d+)?$/.test(a.value) && !["d", "points", "viewBox", "version"].includes(jsxName)) attrs.push(`${jsxName}={${a.value}}`);
    else attrs.push(`${jsxName}=${JSON.stringify(a.value)}`);
  }
  if (depth === 1 && (mode === "svg" || mode === "native") && el.localName === "svg") attrs.push("{...props}");
  const open = `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}`;
  const kids = Array.from(el.childNodes).map((c) => convertNode(c, depth + 1, mode, ind)).join("");
  if (!kids.trim() || VOID.has(tag)) return `${pad}${open} />\n`;
  return `${pad}${open}>\n${kids}${pad}</${tag}>\n`;
}

export default function Jsx({ preset }: ToolProps) {
  const mode = (preset?.mode as Mode) ?? "html";
  const [name, setName] = useState(mode === "html" ? "MyComponent" : "ClockIcon");
  const [wrapComp, setWrapComp] = useState(true);
  const [ts, setTs] = useState(true);
  const [indent, setIndent] = useState("  ");

  const run = useCallback(
    (input: string) => {
      const isSvg = mode !== "html";
      const doc = isSvg ? new DOMParser().parseFromString(input.trim(), "image/svg+xml") : new DOMParser().parseFromString(`<body>${input}</body>`, "text/html");
      if (isSvg && doc.querySelector("parsererror")) throw new Error("Couldn't parse the SVG. Check that it is well-formed XML.");
      const roots = isSvg ? [doc.documentElement] : Array.from(doc.body.childNodes);
      const depth = wrapComp ? 2 : 0;
      let body = roots.map((n) => convertNode(n, depth, mode, indent)).join("");
      const multi = roots.filter((n) => n.nodeType === 1).length > 1;
      if (multi) body = `${indent.repeat(depth)}<>\n${roots.map((n) => convertNode(n, depth + 1, mode, indent)).join("")}${indent.repeat(depth)}</>\n`;
      if (!wrapComp) return { output: body };
      const comp = pascal(name || "Component");
      if (mode === "native") {
        const used = Array.from(new Set(Array.from(doc.querySelectorAll("*")).map((e) => pascal(e.localName)))).filter((t) => t !== "Svg");
        return {
          output: `import Svg, { ${used.join(", ")} } from "react-native-svg";\n${ts ? 'import type { SvgProps } from "react-native-svg";\n' : ""}\nexport default function ${comp}(props${ts ? ": SvgProps" : ""}) {\n${indent}return (\n${body.replace(/^(\s*)<Svg/m, "$1<Svg")}${indent});\n}\n`,
        };
      }
      const propsT = mode === "svg" ? (ts ? "props: React.SVGProps<SVGSVGElement>" : "props") : "";
      return { output: `export default function ${comp}(${propsT}) {\n${indent}return (\n${body}${indent});\n}\n` };
    },
    [mode, name, wrapComp, ts, indent],
  );

  return (
    <Transform
      id={`jsx:${mode}`}
      sample={mode === "html" ? HTML : SVG}
      run={run}
      inputLang={mode === "html" ? "html" : "xml"}
      outputLang="jsx"
      inputTitle={mode === "html" ? "HTML" : "SVG"}
      outputTitle={mode === "native" ? "React Native" : "JSX"}
      downloadName={`${pascal(name || "Component")}.${ts ? "tsx" : "jsx"}`}
      options={
        <>
          <Toggle checked={wrapComp} onChange={setWrapComp} label="Wrap in component" />
          {wrapComp && (
            <label className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-muted">Name</span>
              <TextInput value={name} onChange={(e) => setName(e.target.value)} className="w-36" />
            </label>
          )}
          {mode !== "html" && <Toggle checked={ts} onChange={setTs} label="TypeScript" />}
          <Select label="Indent" value={indent} onChange={setIndent} options={[["  ", "2 spaces"], ["    ", "4 spaces"], ["\t", "Tab"]]} />
        </>
      }
    />
  );
}
