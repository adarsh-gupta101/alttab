"use client";

import { useEffect, useState } from "react";
import { Globe, Monitor, Cpu, Smartphone, Bot } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, Pane, TextArea } from "@/components/ui/kit";

const SAMPLES = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.81 Mobile Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "curl/8.5.0",
];

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Ua() {
  const [ua, setUa] = usePref("ua:text", SAMPLES[0]);
  const [r, setR] = useState<any>(null);
  useEffect(() => {
    (async () => {
      const { UAParser } = await import("ua-parser-js");
      setR(new UAParser(ua).getResult());
    })();
  }, [ua]);
  const bot = /bot|crawl|spider|slurp|facebookexternalhit|curl|wget|python-requests|httpclient|postman|headless/i.test(ua);
  const cards = r
    ? [
        [Globe, "Browser", [r.browser.name, r.browser.version].filter(Boolean).join(" ") || "Unknown", r.engine.name ? `${r.engine.name} ${r.engine.version ?? ""}` : ""],
        [Monitor, "Operating system", [r.os.name, r.os.version].filter(Boolean).join(" ") || "Unknown", ""],
        [Smartphone, "Device", r.device.type ? `${r.device.type}${r.device.vendor ? ` · ${r.device.vendor}` : ""}${r.device.model ? ` ${r.device.model}` : ""}` : "Desktop (likely)", ""],
        [Cpu, "CPU", r.cpu.architecture ?? "Unknown", ""],
        [Bot, "Bot / tool", bot ? "Yes" : "No", bot ? "Looks like a crawler or HTTP client" : ""],
      ]
    : [];
  return (
    <div className="space-y-4">
      <Pane title="User-Agent string" actions={<><Button size="sm" variant="ghost" onClick={() => setUa(navigator.userAgent)}>Use mine</Button><CopyButton text={ua} /></>}>
        <TextArea value={ua} onChange={(e) => setUa(e.target.value)} rows={3} className="break-all" />
      </Pane>
      <div className="flex flex-wrap gap-1.5">
        {SAMPLES.map((s) => <button key={s} onClick={() => setUa(s)} className="max-w-[260px] truncate rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11.5px] text-muted hover:text-fg">{s}</button>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map(([Icon, label, value, sub]) => (
          <div key={label as string} className="rounded-xl border border-border bg-surface p-4 shadow-card">
            <Icon className="h-5 w-5 text-accent" />
            <div className="mt-2 text-[11px] tracking-wide text-faint uppercase">{label as string}</div>
            <div className="mt-0.5 font-semibold capitalize">{value as string}</div>
            {sub && <div className="text-[12px] text-muted">{sub as string}</div>}
          </div>
        ))}
      </div>
      {r && (
        <Pane title="Raw result (ua-parser-js)" actions={<CopyButton text={JSON.stringify(r, null, 2)} />}>
          <pre className="p-3.5 font-mono text-[12px]">{JSON.stringify(r, null, 2)}</pre>
        </Pane>
      )}
      <p className="text-xs text-faint">Modern Chromium browsers freeze parts of the UA string (e.g. Windows 11 still reports “Windows NT 10.0”). Use User-Agent Client Hints for exact versions.</p>
    </div>
  );
}
