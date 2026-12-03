"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { Segmented, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SCSS = `@use "sass:math";

$brand: #6d5cff;
$radius: 8px;

@mixin button-variant($bg, $fg: white) {
  background: $bg;
  color: $fg;
  &:hover { background: darken($bg, 8%); }
}

.btn {
  padding: 8px 14px;
  border-radius: $radius;
  @include button-variant($brand);

  &--ghost {
    @include button-variant(transparent, $brand);
    border: 1px solid rgba($brand, 0.4);
  }

  .icon { width: math.div(24px, 1.5); }
}

@each $name, $size in (sm: 12px, md: 14px, lg: 18px) {
  .text-#{$name} { font-size: $size; }
}`;
const LESS = `@brand: #6d5cff;
@radius: 8px;

.button-variant(@bg; @fg: white) {
  background: @bg;
  color: @fg;
  &:hover { background: darken(@bg, 8%); }
}

.btn {
  padding: 8px 14px;
  border-radius: @radius;
  .button-variant(@brand);

  &--ghost {
    .button-variant(transparent; @brand);
    border: 1px solid fade(@brand, 40%);
  }
  .icon { width: (24px / 1.5); }
}

each(@sizes, {
  .text-@{key} { font-size: @value; }
});
@sizes: { sm: 12px; md: 14px; lg: 18px; }`;

export default function CssCompile({ preset }: ToolProps) {
  const lang = (preset?.lang as string) ?? "scss";
  const [syntax, setSyntax] = useState<"scss" | "indented">("scss");
  const [compressed, setCompressed] = useState(false);
  const run = useCallback(
    async (input: string) => {
      if (lang === "less") {
        const less = (await import("less/dist/less.min.js")).default;
        const out = await less.render(input, { compress: compressed } as never);
        return { output: out.css };
      }
      const sass = await import("sass");
      const res = sass.compileString(input, { syntax: syntax === "indented" ? "indented" : "scss", style: compressed ? "compressed" : "expanded" });
      return { output: res.css + "\n" };
    },
    [lang, syntax, compressed],
  );
  return (
    <Transform
      id={`css-compile:${lang}`}
      sample={lang === "less" ? LESS : SCSS}
      run={run}
      inputLang="css"
      outputLang="css"
      inputTitle={lang === "less" ? "LESS" : syntax === "indented" ? "Sass (indented)" : "SCSS"}
      outputTitle="CSS"
      downloadName="styles.css"
      options={
        <>
          {lang === "scss" && <Segmented value={syntax} onChange={setSyntax} options={[["scss", "SCSS"], ["indented", "Indented .sass"]]} />}
          <Toggle checked={compressed} onChange={setCompressed} label="Minify output" />
        </>
      }
    />
  );
}
