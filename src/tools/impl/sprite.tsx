"use client";

import { useEffect, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { canvasOf, checker, loadImageFile, toBlob } from "@/lib/imageUtil";
import { Button, CopyButton, downloadBlob, FileDrop, NumberInput, Pane, Segmented, TextInput } from "@/components/ui/kit";

interface Item { name: string; img: HTMLImageElement }

export default function Sprite() {
  const [items, setItems] = useState<Item[]>([]);
  const [layout, setLayout] = useState<"grid" | "row" | "column">("grid");
  const [pad, setPad] = useState(2);
  const [prefix, setPrefix] = useState("icon");
  const [size, setSize] = useState(0);
  const [out, setOut] = useState<{ url: string; w: number; h: number; css: string } | null>(null);

  useEffect(() => {
    if (!items.length) return setOut(null);
    const dims = items.map((i) => ({ w: size || i.img.naturalWidth, h: size || i.img.naturalHeight }));
    const cellW = Math.max(...dims.map((d) => d.w));
    const cellH = Math.max(...dims.map((d) => d.h));
    const cols = layout === "row" ? items.length : layout === "column" ? 1 : Math.ceil(Math.sqrt(items.length));
    const rows = Math.ceil(items.length / cols);
    const W = cols * (cellW + pad) + pad;
    const H = rows * (cellH + pad) + pad;
    const { canvas, ctx } = canvasOf(W, H);
    const rules: string[] = [];
    items.forEach((it, i) => {
      const x = pad + (i % cols) * (cellW + pad);
      const y = pad + Math.floor(i / cols) * (cellH + pad);
      ctx.drawImage(it.img, x, y, dims[i].w, dims[i].h);
      const cls = `${prefix}-${it.name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").toLowerCase()}`;
      rules.push(`.${cls} { width: ${dims[i].w}px; height: ${dims[i].h}px; background-position: -${x}px -${y}px; }`);
    });
    const css = `.${prefix} {\n  display: inline-block;\n  background-image: url("sprite.png");\n  background-repeat: no-repeat;\n}\n${rules.join("\n")}\n\n/* HiDPI: export at 2× and add background-size: ${W / 2}px ${H / 2}px */`;
    setOut({ url: canvas.toDataURL(), w: W, h: H, css });
  }, [items, layout, pad, prefix, size]);

  async function add(files: File[]) {
    const loaded = await Promise.all(files.filter((f) => f.type.startsWith("image/")).map(async (f) => ({ name: f.name, img: (await loadImageFile(f)).img })));
    setItems((cur) => [...cur, ...loaded]);
  }

  async function download() {
    const img = new Image();
    img.src = out!.url;
    await img.decode();
    const { canvas, ctx } = canvasOf(out!.w, out!.h);
    ctx.drawImage(img, 0, 0);
    downloadBlob(await toBlob(canvas), "sprite.png");
  }

  return (
    <div className="space-y-4">
      <FileDrop onFiles={add} accept="image/*" multiple><p className="text-sm font-medium">Drop icons (PNG, SVG, WebP), multiple at once</p></FileDrop>
      {items.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented value={layout} onChange={setLayout} options={[["grid", "Grid"], ["row", "Horizontal"], ["column", "Vertical"]]} />
            <NumberInput label="Padding" value={pad} onChange={setPad} min={0} max={64} />
            <NumberInput label="Resize to px (0 = original)" value={size} onChange={setSize} min={0} max={512} />
            <label className="flex items-center gap-2 text-[12px] text-muted">Class prefix <TextInput value={prefix} onChange={(e) => setPrefix(e.target.value.replace(/[^\w-]/g, ""))} className="w-24" /></label>
            <Button variant="primary" onClick={download} className="ml-auto"><Download className="h-4 w-4" /> sprite.png</Button>
            <Button variant="ghost" onClick={() => setItems([])}><Trash2 className="h-4 w-4" /></Button>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Pane title={out ? `Sprite · ${out.w}×${out.h}px · ${items.length} images` : "Sprite"}>
              <div className={`grid min-h-60 place-items-center p-4 ${checker}`}>{/* eslint-disable-next-line @next/next/no-img-element */}{out && <img src={out.url} alt="sprite" className="max-w-full" style={{ imageRendering: "pixelated" }} />}</div>
            </Pane>
            <Pane title="CSS" actions={out && <CopyButton text={out.css} />}><pre className="max-h-[420px] overflow-auto p-3.5 font-mono text-[12px]">{out?.css}</pre></Pane>
          </div>
        </>
      )}
    </div>
  );
}
