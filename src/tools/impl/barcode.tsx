"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Button, downloadBlob, NumberInput, Select, Status, TextInput, Toggle } from "@/components/ui/kit";

const FORMATS: [string, string, string][] = [
  ["CODE128", "Code 128 (any text)", "ALTTAB-2026-0042"], ["EAN13", "EAN-13 (retail)", "590123412345"], ["EAN8", "EAN-8", "9638507"], ["UPC", "UPC-A (US retail)", "12345678901"],
  ["CODE39", "Code 39", "ALTTAB 42"], ["ITF14", "ITF-14 (cartons)", "1540014128876"], ["MSI", "MSI / Plessey", "1234567"], ["pharmacode", "Pharmacode", "1234"], ["codabar", "Codabar (libraries)", "A12345B"],
];

export default function Barcode() {
  const [format, setFormat] = useState("CODE128");
  const [value, setValue] = useState("ALTTAB-2026-0042");
  const [width, setWidth] = useState(2);
  const [height, setHeight] = useState(100);
  const [showText, setShowText] = useState(true);
  const [color, setColor] = useState("#000000");
  const [bg, setBg] = useState("#ffffff");
  const [err, setErr] = useState("");
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    (async () => {
      setErr("");
      const JsBarcode = (await import("jsbarcode")).default;
      try {
        JsBarcode(svg.current, value, { format, width, height, displayValue: showText, lineColor: color, background: bg, margin: 10, valid: (ok: boolean) => !ok && setErr(`“${value}” isn't valid for ${format}.`) });
      } catch (e) {
        setErr(String((e as Error).message ?? e));
      }
    })();
  }, [format, value, width, height, showText, color, bg]);

  function svgText() {
    return new XMLSerializer().serializeToString(svg.current!);
  }
  function png() {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width * 2;
      c.height = img.height * 2;
      const ctx = c.getContext("2d")!;
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      c.toBlob((b) => b && downloadBlob(b, `barcode-${value}.png`));
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText());
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3 shadow-card">
        <Select value={format} onChange={(f) => { setFormat(f); setValue(FORMATS.find((x) => x[0] === f)![2]); }} options={FORMATS.map(([v, l]) => [v, l] as [string, string])} />
        <TextInput value={value} onChange={(e) => setValue(e.target.value)} className="w-56 font-mono" />
        <NumberInput label="Bar width" value={width} onChange={setWidth} min={1} max={6} />
        <NumberInput label="Height" value={height} onChange={setHeight} min={20} max={400} />
        <Toggle checked={showText} onChange={setShowText} label="Show text" />
        <label className="flex items-center gap-1.5 text-[12px] text-muted">Bars <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-10" /></label>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">Bg <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-10" /></label>
      </div>
      {err && <Status kind="error">{err} {format.startsWith("EAN") || format === "UPC" ? "EAN/UPC need digits only; the last check digit is calculated if you leave it out." : ""}</Status>}
      <div className="grid place-items-center overflow-x-auto rounded-2xl border border-border bg-surface p-8 shadow-card">
        <svg ref={svg} />
      </div>
      <div className="flex gap-2">
        <Button variant="primary" onClick={png}><Download className="h-4 w-4" /> PNG</Button>
        <Button onClick={() => downloadBlob(svgText(), `barcode-${value}.svg`, "image/svg+xml")}><Download className="h-4 w-4" /> SVG</Button>
      </div>
    </div>
  );
}
