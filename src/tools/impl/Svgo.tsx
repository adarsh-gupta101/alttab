"use client";

import { useCallback, useState } from "react";
import { optimize } from "svgo/browser";
import { Toggle, NumberInput } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";
import { usePref } from "@/lib/storage";

const SAMPLE = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Generator: Some Editor 1.0 -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="128px" height="128px" viewBox="0 0 128 128">
  <title>Logo</title>
  <defs></defs>
  <g id="Page-1" stroke="none" stroke-width="1" fill="none" fill-rule="evenodd">
    <g id="logo" fill="#6D5CFF">
      <rect x="8.000000" y="8.000000" width="112.000000" height="112.000000" rx="28.000000"></rect>
    </g>
    <path d="M 40.000 64.000 L 76.000 64.000 M 64.000 44.000 L 84.000 64.000 L 64.000 84.000" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

export default function Svgo() {
  const [multipass, setMultipass] = useState(true);
  const [pretty, setPretty] = useState(false);
  const [keepViewBox, setKeepViewBox] = useState(true);
  const [removeDims, setRemoveDims] = useState(false);
  const [precision, setPrecision] = useState(3);
  const [input] = usePref<string>("input:svgo", SAMPLE);

  const run = useCallback(
    (svg: string) => {
      const res = optimize(svg, {
        multipass,
        floatPrecision: precision,
        js2svg: { pretty, indent: 2 },
        plugins: [
          { name: "preset-default", params: { overrides: { removeViewBox: keepViewBox ? false : undefined } } } as never,
          ...(removeDims ? (["removeDimensions"] as const) : []),
          "sortAttrs",
        ],
      });
      const before = new TextEncoder().encode(svg).length;
      const after = new TextEncoder().encode(res.data).length;
      return { output: res.data, note: { kind: "ok" as const, text: `${before.toLocaleString()} B → ${after.toLocaleString()} B (−${Math.round((1 - after / before) * 100)}%)` } };
    },
    [multipass, pretty, keepViewBox, removeDims, precision],
  );

  let previewOut = "";
  try {
    previewOut = input.trim() ? run(input).output : "";
  } catch {}

  return (
    <div>
      <Transform
        id="svgo"
        sample={SAMPLE}
        run={run}
        inputLang="xml"
        outputLang="xml"
        inputTitle="SVG"
        outputTitle="Optimised SVG"
        downloadName="optimized.svg"
        accept=".svg,image/svg+xml"
        wrap
        options={
          <>
            <Toggle checked={multipass} onChange={setMultipass} label="Multipass" />
            <Toggle checked={keepViewBox} onChange={setKeepViewBox} label="Keep viewBox" />
            <Toggle checked={removeDims} onChange={setRemoveDims} label="Remove width/height" />
            <Toggle checked={pretty} onChange={setPretty} label="Pretty print" />
            <NumberInput label="Precision" value={precision} onChange={setPrecision} min={0} max={8} />
          </>
        }
      />
      {previewOut && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {[["Before", input], ["After", previewOut]].map(([label, svg]) => (
            <div key={label} className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="border-b border-border px-3.5 py-2 text-[11.5px] font-semibold tracking-wide text-muted uppercase">{label}</div>
              <div className="grid h-48 place-items-center [background-image:repeating-conic-gradient(var(--surface-3)_0_25%,transparent_0_50%)] [background-size:14px_14px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={label} className="max-h-40 max-w-[80%]" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
