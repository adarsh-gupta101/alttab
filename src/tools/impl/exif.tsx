"use client";

import { useState } from "react";
import { Download, MapPin, ShieldCheck } from "lucide-react";
import type { ToolProps } from "..";
import { canvasOf, loadImageFile, toBlob } from "@/lib/imageUtil";
import { Button, CopyButton, downloadBlob, FileDrop, formatBytes, Pane, Status } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */

const NICE: Record<string, string> = { Make: "Camera make", Model: "Camera model", LensModel: "Lens", DateTimeOriginal: "Taken", ExposureTime: "Shutter", FNumber: "Aperture", ISO: "ISO", FocalLength: "Focal length", Software: "Software", Artist: "Artist", Copyright: "Copyright", ImageWidth: "Width", ImageHeight: "Height", Orientation: "Orientation", latitude: "Latitude", longitude: "Longitude", GPSAltitude: "Altitude" };

function fmt(k: string, v: any): string {
  if (v instanceof Date) return v.toLocaleString();
  if (k === "ExposureTime" && typeof v === "number") return v < 1 ? `1/${Math.round(1 / v)} s` : `${v} s`;
  if (k === "FNumber") return `f/${v}`;
  if (k === "FocalLength") return `${v} mm`;
  if (v instanceof Uint8Array || ArrayBuffer.isView(v)) return `(${(v as Uint8Array).length} bytes)`;
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object" && v) return JSON.stringify(v);
  return String(v);
}

export default function Exif({ preset }: ToolProps) {
  const strip = preset?.mode === "strip";
  const [file, setFile] = useState<File | null>(null);
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [err, setErr] = useState("");
  const [cleaned, setCleaned] = useState<{ blob: Blob; url: string } | null>(null);

  async function load(f: File[]) {
    setErr("");
    setCleaned(null);
    setFile(f[0]);
    try {
      const exifr = (await import("exifr")).default;
      const d = await exifr.parse(f[0], { tiff: true, exif: true, gps: true, iptc: true, xmp: true, icc: false, mergeOutput: true, translateValues: true, reviveValues: true });
      setData(d ?? {});
    } catch (e) {
      setData({});
      setErr("Couldn't read metadata: " + (e as Error).message);
    }
  }

  async function removeMeta() {
    if (!file) return;
    const { img } = await loadImageFile(file);
    const { canvas, ctx } = canvasOf(img.naturalWidth, img.naturalHeight);
    ctx.drawImage(img, 0, 0);
    const type = /png/.test(file.type) ? "image/png" : /webp/.test(file.type) ? "image/webp" : "image/jpeg";
    const blob = await toBlob(canvas, type, 0.95);
    setCleaned({ blob, url: URL.createObjectURL(blob) });
  }

  const gps = data?.latitude !== undefined && data?.longitude !== undefined;
  const entries = data ? Object.entries(data).filter(([, v]) => v !== undefined && v !== null && v !== "") : [];
  const key = entries.filter(([k]) => NICE[k]);
  const rest = entries.filter(([k]) => !NICE[k]);
  const sensitive = entries.filter(([k]) => /latitude|longitude|GPS|SerialNumber|OwnerName|Artist|CameraOwner|HostComputer|Software/i.test(k)).length;

  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept="image/jpeg,image/png,image/webp,image/heic,image/tiff,image/avif"><p className="text-sm font-medium">{file ? `${file.name} · ${formatBytes(file.size)}` : "Drop a photo (JPG, HEIC, PNG, WebP, TIFF)"}</p><p className="text-xs text-muted">Read on your device. Photos are never uploaded.</p></FileDrop>
      {err && <Status kind="error">{err}</Status>}
      {data && (
        <>
          {entries.length === 0 ? <Status kind="ok">No EXIF/XMP/IPTC metadata found in this image.</Status> : (
            <Status kind={gps || sensitive ? "error" : "info"}>
              {entries.length} metadata fields found{gps ? ". This photo contains GPS coordinates: anyone you share it with can see where it was taken." : sensitive ? ". It includes potentially identifying fields." : "."}
            </Status>
          )}
          <div className="flex flex-wrap gap-2">
            {(strip || entries.length > 0) && <Button variant={strip ? "primary" : "secondary"} onClick={removeMeta}><ShieldCheck className="h-4 w-4" /> Remove all metadata</Button>}
            {cleaned && <Button variant="primary" onClick={() => downloadBlob(cleaned.blob, file!.name.replace(/(\.\w+)$/, "-clean$1"))}><Download className="h-4 w-4" /> Download clean image ({formatBytes(cleaned.blob.size)})</Button>}
          </div>
          {cleaned && <Status kind="ok">Metadata removed by re-encoding the pixels. Colour profile and orientation are applied, so the image looks the same.</Status>}
          {entries.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-4">
                {key.length > 0 && <Pane title="Summary"><table className="w-full text-[13px]"><tbody>{key.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-36 px-3.5 py-1.5 text-muted">{NICE[k]}</td><td className="px-3.5 py-1.5 font-mono text-[12.5px]">{fmt(k, v)}</td></tr>)}</tbody></table></Pane>}
                {gps && (
                  <Pane title="Location" actions={<CopyButton text={`${data.latitude}, ${data.longitude}`} />}>
                    <div className="flex items-center gap-3 p-4 text-sm">
                      <MapPin className="h-5 w-5 text-bad" />
                      <span className="font-mono">{Number(data.latitude).toFixed(6)}, {Number(data.longitude).toFixed(6)}</span>
                      <a href={`https://www.openstreetmap.org/?mlat=${data.latitude}&mlon=${data.longitude}#map=16/${data.latitude}/${data.longitude}`} target="_blank" rel="noopener noreferrer" className="ml-auto text-accent hover:underline">Open map ↗</a>
                    </div>
                  </Pane>
                )}
              </div>
              <Pane title={`All fields (${rest.length + key.length})`} actions={<CopyButton text={JSON.stringify(data, (_k, v) => (ArrayBuffer.isView(v) ? `(${(v as Uint8Array).length} bytes)` : v), 2)} label="Copy JSON" />} bodyClassName="max-h-[520px] overflow-auto">
                <table className="w-full text-[12.5px]"><tbody>{[...key, ...rest].map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-48 px-3.5 py-1 font-mono text-accent">{k}</td><td className="px-3.5 py-1 break-all">{fmt(k, v)}</td></tr>)}</tbody></table>
              </Pane>
            </div>
          )}
        </>
      )}
    </div>
  );
}
