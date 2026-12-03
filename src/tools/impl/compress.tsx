"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { base64ToBytes, bytesToBase64, bytesToHex } from "@/lib/bytes";
import { Segmented, Select } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

type Algo = "gzip" | "deflate" | "deflate-raw";

export default function Compress({ preset }: ToolProps) {
  const [algo, setAlgo] = useState<Algo>((preset?.algo as Algo) === "deflate" ? "deflate" : "gzip");
  const [dir, setDir] = useState<"compress" | "decompress">("compress");
  const [level, setLevel] = useState(6);
  const [outEnc, setOutEnc] = useState<"base64" | "hex">("base64");

  const run = useCallback(
    async (input: string) => {
      const f = await import("fflate");
      if (dir === "compress") {
        const data = new TextEncoder().encode(input);
        const lvl = level as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
        const out = algo === "gzip" ? f.gzipSync(data, { level: lvl }) : algo === "deflate" ? f.zlibSync(data, { level: lvl }) : f.deflateSync(data, { level: lvl });
        return {
          output: outEnc === "base64" ? bytesToBase64(out) : bytesToHex(out),
          note: { kind: "ok" as const, text: `${data.length.toLocaleString()} B → ${out.length.toLocaleString()} B (${data.length ? Math.round((out.length / data.length) * 100) : 0}% of original)` },
        };
      }
      const clean = input.trim();
      const bytes = /^[0-9a-f\s]+$/i.test(clean) && clean.replace(/\s/g, "").length % 2 === 0 && !/[g-z]/i.test(clean) && clean.length > 20 && outEnc === "hex"
        ? new Uint8Array(clean.replace(/\s/g, "").match(/../g)!.map((h) => parseInt(h, 16)))
        : base64ToBytes(clean);
      let out: Uint8Array;
      let used: string = algo;
      try {
        // auto-detect: gzip magic 1f8b, zlib 78xx
        if (bytes[0] === 0x1f && bytes[1] === 0x8b) { out = f.gunzipSync(bytes); used = "gzip"; }
        else if (bytes[0] === 0x78) { out = f.unzlibSync(bytes); used = "zlib/deflate"; }
        else { out = f.inflateSync(bytes); used = "raw deflate"; }
      } catch (e) {
        throw new Error(`Couldn't decompress: ${(e as Error).message}. Check that the input is complete ${outEnc === "hex" ? "hex" : "Base64"}.`);
      }
      return { output: new TextDecoder().decode(out), note: { kind: "ok" as const, text: `Detected ${used} · ${bytes.length.toLocaleString()} B → ${out.length.toLocaleString()} B` } };
    },
    [algo, dir, level, outEnc],
  );

  return (
    <Transform
      key={dir}
      id={`compress:${dir}`}
      sample={dir === "compress" ? '{"event":"page_view","path":"/pricing","referrer":"https://google.com","ua":"Mozilla/5.0","ts":1733100000,"repeat":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}' : "H4sIAAAAAAAACgXBOw5AUBAF0K2MqVGJQqmyABsY3vWJ9xEzQoi9O+flAFWZwQ138D7RdKRA4s1kyKhfViXDbXSJ0vys+w5HEh21oqirAnFMDq7knNPGjR0nvh8Vxzw+VAAAAA=="}
      run={run}
      wrap
      inputTitle={dir === "compress" ? "Text" : `Compressed (${outEnc})`}
      outputTitle={dir === "compress" ? `Compressed (${outEnc})` : "Text"}
      options={
        <>
          <Segmented value={dir} onChange={setDir} options={[["compress", "Compress"], ["decompress", "Decompress"]]} />
          {dir === "compress" && <Select value={algo} onChange={setAlgo} options={[["gzip", "gzip"], ["deflate", "zlib (deflate)"], ["deflate-raw", "raw deflate"]]} />}
          {dir === "compress" && <Select label="Level" value={level} onChange={setLevel} options={[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, String(n)] as [number, string])} />}
          <Select label="Encoding" value={outEnc} onChange={setOutEnc} options={[["base64", "Base64"], ["hex", "Hex"]]} />
        </>
      }
    />
  );
}
