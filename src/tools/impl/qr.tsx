"use client";

import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, downloadBlob, NumberInput, Pane, Segmented, Select, TextArea, TextInput, Toggle } from "@/components/ui/kit";

type Kind = "text" | "wifi" | "upi" | "vcard" | "email" | "sms" | "geo";

const escWifi = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");

export default function Qr({ preset }: ToolProps) {
  const [kind, setKind] = useState<Kind>((preset?.kind as Kind) ?? "text");
  const [text, setText] = usePref("qr:text", "https://alttab.live");
  const [ssid, setSsid] = useState("MyHomeWiFi");
  const [pass, setPass] = useState("correct-horse-battery");
  const [sec, setSec] = useState("WPA");
  const [hidden, setHidden] = useState(false);
  const [vpa, setVpa] = useState("merchant@upi");
  const [payee, setPayee] = useState("Acme Store");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("Order 1042");
  const [vc, setVc] = useState({ first: "Ada", last: "Lovelace", org: "Analytical Engines Ltd", title: "Engineer", phone: "+44 20 7946 0958", email: "ada@example.com", url: "https://example.com", address: "" });
  const [mail, setMail] = useState({ to: "hello@example.com", subject: "Hi", body: "" });
  const [geo, setGeo] = useState({ lat: "51.5074", lng: "-0.1278" });
  const [ecc, setEcc] = useState<"L" | "M" | "Q" | "H">("M");
  const [size, setSize] = useState(512);
  const [margin, setMargin] = useState(2);
  const [dark, setDark] = useState("#111111");
  const [light, setLight] = useState("#ffffff");
  const [transparent, setTransparent] = useState(false);
  const [svg, setSvg] = useState("");
  const [err, setErr] = useState("");

  const payload = useMemo(() => {
    switch (kind) {
      case "wifi": return `WIFI:T:${sec === "none" ? "nopass" : sec};S:${escWifi(ssid)};${sec === "none" ? "" : `P:${escWifi(pass)};`}${hidden ? "H:true;" : ""};`;
      case "upi": {
        const p = new URLSearchParams({ pa: vpa, pn: payee, cu: "INR" });
        if (amount) p.set("am", amount);
        if (note) p.set("tn", note);
        return `upi://pay?${p.toString().replace(/\+/g, "%20")}`;
      }
      case "vcard": return ["BEGIN:VCARD", "VERSION:3.0", `N:${vc.last};${vc.first};;;`, `FN:${vc.first} ${vc.last}`, vc.org && `ORG:${vc.org}`, vc.title && `TITLE:${vc.title}`, vc.phone && `TEL;TYPE=CELL:${vc.phone}`, vc.email && `EMAIL:${vc.email}`, vc.url && `URL:${vc.url}`, vc.address && `ADR:;;${vc.address};;;;`, "END:VCARD"].filter(Boolean).join("\n");
      case "email": return `mailto:${mail.to}?${new URLSearchParams({ ...(mail.subject ? { subject: mail.subject } : {}), ...(mail.body ? { body: mail.body } : {}) }).toString().replace(/\+/g, "%20")}`;
      case "sms": return `SMSTO:${mail.to}:${mail.body}`;
      case "geo": return `geo:${geo.lat},${geo.lng}`;
      default: return text;
    }
  }, [kind, text, ssid, pass, sec, hidden, vpa, payee, amount, note, vc, mail, geo]);

  useEffect(() => {
    let c = false;
    (async () => {
      setErr("");
      try {
        const QR = await import("qrcode");
        const s = await QR.toString(payload || " ", { type: "svg", errorCorrectionLevel: ecc, margin, color: { dark, light: transparent ? "#0000" : light } });
        if (!c) setSvg(s);
      } catch (e) {
        if (!c) setErr((e as Error).message);
      }
    })();
    return () => {
      c = true;
    };
  }, [payload, ecc, margin, dark, light, transparent]);

  async function png() {
    const QR = await import("qrcode");
    const canvas = document.createElement("canvas");
    await QR.toCanvas(canvas, payload, { errorCorrectionLevel: ecc, margin, width: size, color: { dark, light: transparent ? "#0000" : light } });
    canvas.toBlob((b) => b && downloadBlob(b, "qr-code.png"));
  }

  const field = (label: string, v: string, set: (s: string) => void, ph?: string, type = "text") => (
    <label className="block">
      <span className="mb-1 block text-[12px] text-muted">{label}</span>
      <TextInput value={v} onChange={(e) => set(e.target.value)} placeholder={ph} type={type} className="w-full" />
    </label>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <Segmented value={kind} onChange={setKind} options={[["text", "URL / Text"], ["wifi", "Wi-Fi"], ["upi", "UPI"], ["vcard", "vCard"], ["email", "Email"], ["sms", "SMS"], ["geo", "Location"]]} />
        <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
          {kind === "text" && <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="rounded-lg border border-border" placeholder="https://… or any text" />}
          {kind === "wifi" && (
            <>
              {field("Network name (SSID)", ssid, setSsid)}
              <Select label="Security" value={sec} onChange={setSec} options={[["WPA", "WPA/WPA2/WPA3"], ["WEP", "WEP"], ["none", "None (open)"]]} />
              {sec !== "none" && field("Password", pass, setPass)}
              <Toggle checked={hidden} onChange={setHidden} label="Hidden network" />
            </>
          )}
          {kind === "upi" && (
            <>
              {field("UPI ID (VPA)", vpa, setVpa, "name@bank")}
              {field("Payee name", payee, setPayee)}
              {field("Amount (₹, leave empty to let payer choose)", amount, setAmount, "e.g. 499.00")}
              {field("Note", note, setNote)}
            </>
          )}
          {kind === "vcard" && (
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(vc) as (keyof typeof vc)[]).map((k) => <TextInput key={k} value={vc[k]} onChange={(e) => setVc({ ...vc, [k]: e.target.value })} placeholder={k[0].toUpperCase() + k.slice(1)} />)}
            </div>
          )}
          {(kind === "email" || kind === "sms") && (
            <>
              {field(kind === "sms" ? "Phone number" : "To", mail.to, (v) => setMail({ ...mail, to: v }))}
              {kind === "email" && field("Subject", mail.subject, (v) => setMail({ ...mail, subject: v }))}
              {field("Message", mail.body, (v) => setMail({ ...mail, body: v }))}
            </>
          )}
          {kind === "geo" && (
            <div className="grid grid-cols-2 gap-2">
              {field("Latitude", geo.lat, (v) => setGeo({ ...geo, lat: v }))}
              {field("Longitude", geo.lng, (v) => setGeo({ ...geo, lng: v }))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-3 text-[12px] text-muted shadow-card">
          <Select label="Error correction" value={ecc} onChange={setEcc} options={[["L", "L 7%"], ["M", "M 15%"], ["Q", "Q 25%"], ["H", "H 30%"]]} />
          <NumberInput label="Margin" value={margin} onChange={setMargin} min={0} max={10} />
          <NumberInput label="PNG px" value={size} onChange={setSize} min={64} max={4096} />
          <label className="flex items-center gap-1.5">Fg <input type="color" value={dark} onChange={(e) => setDark(e.target.value)} className="h-7 w-9" /></label>
          <label className="flex items-center gap-1.5">Bg <input type="color" value={light} onChange={(e) => setLight(e.target.value)} className="h-7 w-9" /></label>
          <Toggle checked={transparent} onChange={setTransparent} label="Transparent" />
        </div>
      </div>
      <div className="space-y-3">
        <div className="grid place-items-center rounded-2xl border border-border bg-surface p-6 shadow-card">
          {err ? <p className="text-sm text-bad">{err}</p> : <div className="w-full max-w-[320px] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />}
        </div>
        <div className="flex gap-2">
          <Button variant="primary" onClick={png} className="flex-1"><Download className="h-4 w-4" /> PNG</Button>
          <Button onClick={() => downloadBlob(svg, "qr-code.svg", "image/svg+xml")} className="flex-1"><Download className="h-4 w-4" /> SVG</Button>
        </div>
        <Pane title="Encoded content" actions={<CopyButton text={payload} />}>
          <p className="p-3 font-mono text-[12px] break-all whitespace-pre-wrap text-muted">{payload}</p>
        </Pane>
      </div>
    </div>
  );
}
