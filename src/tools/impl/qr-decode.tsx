"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, ExternalLink } from "lucide-react";
import { Button, CopyButton, FileDrop, Pane, Status } from "@/components/ui/kit";

async function decodeImage(src: CanvasImageSource, w: number, h: number) {
  const jsQR = (await import("jsqr")).default;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1600 / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data.data, data.width, data.height, { inversionAttempts: "attemptBoth" });
}

function describe(text: string) {
  if (/^https?:\/\//i.test(text)) return { kind: "URL", fields: [["Link", text]] };
  if (text.startsWith("WIFI:")) {
    const f = Object.fromEntries([...text.matchAll(/([TSPH]):((?:\\.|[^;])*);/g)].map((m) => [m[1], m[2].replace(/\\(.)/g, "$1")]));
    return { kind: "Wi-Fi network", fields: [["Network (SSID)", f.S ?? ""], ["Password", f.P ?? ""], ["Security", f.T ?? "none"], ["Hidden", f.H === "true" ? "yes" : "no"]] };
  }
  if (text.startsWith("upi://")) {
    const u = new URL(text);
    return { kind: "UPI payment", fields: [["Payee VPA", u.searchParams.get("pa") ?? ""], ["Name", u.searchParams.get("pn") ?? ""], ["Amount", u.searchParams.get("am") ?? "(any)"], ["Note", u.searchParams.get("tn") ?? ""]] };
  }
  if (text.startsWith("BEGIN:VCARD")) {
    const get = (k: string) => text.match(new RegExp(`^${k}[^:]*:(.*)$`, "m"))?.[1] ?? "";
    return { kind: "Contact (vCard)", fields: [["Name", get("FN")], ["Phone", get("TEL")], ["Email", get("EMAIL")], ["Organisation", get("ORG")]] };
  }
  if (/^mailto:/i.test(text)) return { kind: "Email", fields: [["To", text.slice(7)]] };
  if (/^tel:/i.test(text)) return { kind: "Phone", fields: [["Number", text.slice(4)]] };
  if (/^otpauth:\/\//.test(text)) return { kind: "2FA (TOTP) secret", fields: [["URI", text]] };
  return { kind: "Text", fields: [] as string[][] };
}

export default function QrDecode() {
  const [result, setResult] = useState<string | null>(null);
  const [preview, setPreview] = useState("");
  const [err, setErr] = useState("");
  const [cam, setCam] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  async function onFiles(files: File[]) {
    setErr("");
    setResult(null);
    const url = URL.createObjectURL(files[0]);
    setPreview(url);
    const img = new Image();
    img.onload = async () => {
      const r = await decodeImage(img, img.naturalWidth, img.naturalHeight);
      if (r) setResult(r.data);
      else setErr("No QR code found. Try a sharper or tighter crop of the code.");
    };
    img.src = url;
  }

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith("image/"));
      if (f) onFiles([f]);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  useEffect(() => {
    if (!cam) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const tick = async () => {
          if (stop) return;
          if (v.videoWidth) {
            const r = await decodeImage(v, v.videoWidth, v.videoHeight);
            if (r) {
              setResult(r.data);
              setCam(false);
              return;
            }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        setErr("Camera access was blocked or no camera is available.");
        setCam(false);
      }
    })();
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cam]);

  const info = result ? describe(result) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <FileDrop onFiles={onFiles} accept="image/*">
          <p className="text-sm font-medium">Drop an image, click to choose, or paste a screenshot (Ctrl+V)</p>
          <p className="text-xs text-muted">Decoded on your device with jsQR.</p>
        </FileDrop>
        <Button onClick={() => setCam(!cam)}>{cam ? <><CameraOff className="h-4 w-4" /> Stop camera</> : <><Camera className="h-4 w-4" /> Scan with camera</>}</Button>
        {cam && <video ref={video} className="w-full rounded-xl border border-border" muted playsInline />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview && !cam && <img src={preview} alt="Uploaded" className="max-h-72 rounded-xl border border-border" />}
      </div>
      <div className="space-y-3">
        {err && <Status kind="error">{err}</Status>}
        {result && info && (
          <>
            <Status kind="ok">Found a QR code · {info.kind}</Status>
            <Pane title="Content" actions={<CopyButton text={result} />}>
              <p className="p-3.5 font-mono text-[13px] break-all whitespace-pre-wrap">{result}</p>
              {/^https?:\/\//i.test(result) && (
                <div className="px-3.5 pb-3">
                  <a href={result} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-sm text-accent hover:underline">
                    Open link <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <p className="mt-1 text-xs text-faint">Check the domain before opening links from unknown QR codes.</p>
                </div>
              )}
            </Pane>
            {info.fields.length > 0 && (
              <Pane title={info.kind}>
                <table className="w-full text-[13px]"><tbody>{info.fields.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-40 px-3.5 py-2 text-muted">{k}</td><td className="px-3.5 py-2 font-mono text-[12.5px] break-all">{v}</td></tr>)}</tbody></table>
              </Pane>
            )}
          </>
        )}
      </div>
    </div>
  );
}
