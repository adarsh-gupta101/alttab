"use client";

import { useCallback, useState } from "react";
import { Select, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `.button {
  display: inline-flex;
  padding: 8px 14px;
  font-size: 14px;
  background-color: #6d5cff;
  color: white;
  border-radius: 8px;
  -webkit-font-smoothing: antialiased;
  transition: background-color 150ms ease;
}

.button:hover {
  background-color: #5a49e6;
}`;

const UNITLESS = new Set(["opacity", "zIndex", "fontWeight", "lineHeight", "flex", "flexGrow", "flexShrink", "order", "zoom", "gridRow", "gridColumn"]);
const camel = (p: string) => (p.startsWith("--") ? p : p.replace(/^-ms-/, "ms-").replace(/^-(webkit|moz)-/, (_, v) => v[0].toUpperCase() + v.slice(1) + "-").replace(/-([a-z])/g, (_, c) => c.toUpperCase()));

export default function CssJs() {
  const [mode, setMode] = useState<"react" | "styled" | "rn">("react");
  const [numbers, setNumbers] = useState(true);
  const run = useCallback(
    (input: string) => {
      const css = input.replace(/\/\*[\s\S]*?\*\//g, "");
      const blocks = css.includes("{") ? [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]] as const) : [["style", css] as const];
      const toObj = (body: string) =>
        Object.fromEntries(
          body
            .split(";")
            .map((d) => d.trim())
            .filter(Boolean)
            .map((d) => {
              const k = camel(d.slice(0, d.indexOf(":")).trim());
              const raw = d.slice(d.indexOf(":") + 1).trim();
              const px = raw.match(/^(-?\d*\.?\d+)px$/);
              const v: string | number = numbers && px ? Number(px[1]) : numbers && /^-?\d*\.?\d+$/.test(raw) && (UNITLESS.has(k) || mode === "rn") ? Number(raw) : raw;
              return [k, v];
            }),
        );
      const name = (sel: string) => sel.replace(/^[.#]/, "").replace(/:(\w+)/g, (_, p) => p[0].toUpperCase() + p.slice(1)).replace(/[^\w]+(\w)/g, (_, c) => c.toUpperCase()) || "style";
      const fmt = (o: object, pad = "  ") => JSON.stringify(o, null, 2).replace(/"([A-Za-z_$][\w$]*)":/g, "$1:").replace(/\n/g, "\n" + pad.slice(2));
      if (mode === "styled") {
        const root = Object.fromEntries(blocks.map(([sel, body]) => [sel, toObj(body)]));
        return { output: `const styles = ${fmt(root)};\n` };
      }
      if (mode === "rn") {
        return { output: `import { StyleSheet } from "react-native";\n\nexport const styles = StyleSheet.create({\n${blocks.map(([sel, body]) => `  ${name(sel)}: ${fmt(toObj(body), "    ")},`).join("\n")}\n});\n` };
      }
      return { output: blocks.map(([sel, body]) => `const ${name(sel)}Style = ${fmt(toObj(body))};`).join("\n\n") + "\n" };
    },
    [mode, numbers],
  );
  return (
    <Transform
      id="css-js"
      sample={SAMPLE}
      run={run}
      inputLang="css"
      outputLang="javascript"
      inputTitle="CSS"
      outputTitle="JavaScript object"
      downloadName="styles.js"
      options={
        <>
          <Select value={mode} onChange={setMode} options={[["react", "React inline style"], ["styled", "CSS-in-JS object (emotion / styled)"], ["rn", "React Native StyleSheet"]]} />
          <Toggle checked={numbers} onChange={setNumbers} label="px → numbers" />
        </>
      }
    />
  );
}
