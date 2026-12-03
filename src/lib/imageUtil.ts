/* Small canvas helpers shared by the image tools. */

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("This browser couldn't decode that image."));
    img.src = url;
  });
}

export async function loadImageFile(file: File | Blob) {
  const url = URL.createObjectURL(file);
  const img = await loadImageFromUrl(url);
  return { img, url };
}

export function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return { canvas: c, ctx: c.getContext("2d", { willReadFrequently: true })! };
}

export function toBlob(c: HTMLCanvasElement, type = "image/png", q?: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error(`Can't encode ${type}`))), type, q));
}

/** Draw a source into a square canvas of `size`, fitting ("contain") with optional padding and background. */
export function drawSquare(src: CanvasImageSource, sw: number, sh: number, size: number, opts: { padding?: number; bg?: string; radius?: number } = {}) {
  const { canvas, ctx } = canvasOf(size, size);
  const r = (opts.radius ?? 0) * size;
  if (opts.bg) {
    ctx.fillStyle = opts.bg;
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, r);
    ctx.fill();
  }
  if (r) {
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, r);
    ctx.clip();
  }
  const pad = (opts.padding ?? 0) * size;
  const inner = size - pad * 2;
  const s = Math.min(inner / sw, inner / sh);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, (size - sw * s) / 2, (size - sh * s) / 2, sw * s, sh * s);
  return canvas;
}

/** Build a .ico file from PNG blobs (PNG-in-ICO is supported by every modern browser and Windows Vista+). */
export async function buildIco(pngs: { size: number; blob: Blob }[]): Promise<Blob> {
  const datas = await Promise.all(pngs.map(async (p) => new Uint8Array(await p.blob.arrayBuffer())));
  const header = new DataView(new ArrayBuffer(6 + 16 * pngs.length));
  header.setUint16(2, 1, true);
  header.setUint16(4, pngs.length, true);
  let offset = 6 + 16 * pngs.length;
  pngs.forEach((p, i) => {
    const o = 6 + i * 16;
    header.setUint8(o, p.size >= 256 ? 0 : p.size);
    header.setUint8(o + 1, p.size >= 256 ? 0 : p.size);
    header.setUint16(o + 4, 1, true);
    header.setUint16(o + 6, 32, true);
    header.setUint32(o + 8, datas[i].length, true);
    header.setUint32(o + 12, offset, true);
    offset += datas[i].length;
  });
  return new Blob([header.buffer, ...(datas as BlobPart[])], { type: "image/x-icon" });
}

export const checker = "[background-image:repeating-conic-gradient(var(--surface-3)_0_25%,transparent_0_50%)] [background-size:14px_14px]";
