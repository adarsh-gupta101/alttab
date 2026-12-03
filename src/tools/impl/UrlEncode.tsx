"use client";

import { useCallback, useMemo, useState } from "react";
import { usePref } from "@/lib/storage";
import { Pane, Segmented, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE_ENC = "https://example.com/search?q=hello world&city=café&tag=dev/tools";
const SAMPLE_DEC = "https%3A%2F%2Fexample.com%2Fsearch%3Fq%3Dhello%20world%26city%3Dcaf%C3%A9";

export default function UrlEncode() {
  const [dir, setDir] = useState<"encode" | "decode">("encode");
  const [scope, setScope] = useState<"component" | "full">("component");
  const [plus, setPlus] = useState(false);
  const sample = dir === "encode" ? SAMPLE_ENC : SAMPLE_DEC;
  const [input] = usePref<string>(`input:url:${dir}`, sample);

  const run = useCallback(
    (s: string) => {
      const lines = s.split("\n");
      const f = (l: string) => {
        if (dir === "encode") {
          const e = scope === "full" ? encodeURI(l) : encodeURIComponent(l);
          return plus ? e.replace(/%20/g, "+") : e;
        }
        try {
          return decodeURIComponent(plus ? l.replace(/\+/g, " ") : l);
        } catch {
          throw new Error("Malformed percent-encoding (a % not followed by two hex digits?).");
        }
      };
      return { output: lines.map(f).join("\n") };
    },
    [dir, scope, plus],
  );

  const parsed = useMemo(() => {
    try {
      const raw = input.trim();
      return new URL(dir === "decode" ? decodeURIComponent(raw) : raw);
    } catch {
      return null;
    }
  }, [input, dir]);

  return (
    <div>
      <Transform
        key={dir}
        id={`url:${dir}`}
        sample={sample}
        run={run}
        wrap
        options={
          <>
            <Segmented value={dir} onChange={setDir} options={[["encode", "Encode"], ["decode", "Decode"]]} />
            {dir === "encode" && (
              <Segmented value={scope} onChange={setScope} options={[["component", "Component"], ["full", "Full URL"]]} />
            )}
            <Toggle checked={plus} onChange={setPlus} label="Space as +" />
          </>
        }
      />
      {parsed && parsed.search && (
        <Pane title="Query parameters" className="mt-4">
          <table className="w-full text-[13px]">
            <tbody>
              {Array.from(parsed.searchParams.entries()).map(([k, v], i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  <td className="w-1/3 px-3.5 py-2 font-mono text-[12px] text-accent">{k}</td>
                  <td className="px-3.5 py-2 font-mono text-[12px] break-all">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Pane>
      )}
    </div>
  );
}
