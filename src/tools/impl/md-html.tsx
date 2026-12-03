"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { Select, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const HTML = `<h1>Release notes</h1>
<p>This release adds <strong>dark mode</strong> and fixes <a href="https://example.com/issues/42">#42</a>.</p>
<h2>Changes</h2>
<ul>
  <li>New <code>--watch</code> flag</li>
  <li>Faster startup</li>
</ul>
<table><thead><tr><th>Option</th><th>Default</th></tr></thead><tbody><tr><td>theme</td><td>auto</td></tr></tbody></table>
<pre><code class="language-bash">npm install my-package</code></pre>
<blockquote><p>Upgrade soon.</p></blockquote>`;
const MD = `# Release notes\n\nThis release adds **dark mode** and fixes [#42](https://example.com/issues/42).\n\n## Changes\n\n- New \`--watch\` flag\n- Faster startup\n\n| Option | Default |\n| ------ | ------- |\n| theme  | auto    |\n\n\`\`\`bash\nnpm install my-package\n\`\`\`\n`;

export default function MdHtml({ preset }: ToolProps) {
  const dir = (preset?.dir as string) ?? "md-html";
  const [heading, setHeading] = useState<"atx" | "setext">("atx");
  const [bullet, setBullet] = useState<"-" | "*" | "+">("-");
  const [fence, setFence] = useState<"fenced" | "indented">("fenced");
  const [gfm, setGfm] = useState(true);
  const [breaks, setBreaks] = useState(false);
  const [sanitize, setSanitize] = useState(true);

  const run = useCallback(
    async (input: string) => {
      if (dir === "html-md") {
        const TurndownService = (await import("turndown")).default;
        const { gfm: gfmPlugin } = await import("turndown-plugin-gfm");
        const td = new TurndownService({ headingStyle: heading, bulletListMarker: bullet, codeBlockStyle: fence, emDelimiter: "*" });
        if (gfm) td.use(gfmPlugin);
        return { output: td.turndown(input) + "\n" };
      }
      const { marked } = await import("marked");
      let html = marked.parse(input, { gfm, breaks, async: false }) as string;
      if (sanitize) html = (await import("dompurify")).default.sanitize(html);
      return { output: html };
    },
    [dir, heading, bullet, fence, gfm, breaks, sanitize],
  );

  const toMd = dir === "html-md";
  return (
    <Transform
      id={`mdhtml:${dir}`}
      sample={toMd ? HTML : MD}
      run={run}
      inputLang={toMd ? "html" : "markdown"}
      outputLang={toMd ? "markdown" : "html"}
      inputTitle={toMd ? "HTML" : "Markdown"}
      outputTitle={toMd ? "Markdown" : "HTML"}
      downloadName={toMd ? "converted.md" : "converted.html"}
      wrap
      options={
        toMd ? (
          <>
            <Select label="Headings" value={heading} onChange={setHeading} options={[["atx", "# ATX"], ["setext", "Underline"]]} />
            <Select label="Bullets" value={bullet} onChange={setBullet} options={[["-", "-"], ["*", "*"], ["+", "+"]]} />
            <Select label="Code" value={fence} onChange={setFence} options={[["fenced", "``` fenced"], ["indented", "Indented"]]} />
            <Toggle checked={gfm} onChange={setGfm} label="GFM tables & strikethrough" />
          </>
        ) : (
          <>
            <Toggle checked={gfm} onChange={setGfm} label="GitHub-flavoured" />
            <Toggle checked={breaks} onChange={setBreaks} label="Line breaks as <br>" />
            <Toggle checked={sanitize} onChange={setSanitize} label="Sanitise HTML" />
          </>
        )
      }
    />
  );
}
