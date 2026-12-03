"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { parseJson } from "@/lib/json";
import { usePref } from "@/lib/storage";
import { CodeEditor, CopyButton, Pane, Segmented, Status, TextArea } from "@/components/ui/kit";
import { JsonTree } from "@/components/ui/JsonTree";

const SAMPLES: Record<string, string> = {
  stripe: `{"id":"evt_1Q2w3E","object":"event","api_version":"2024-06-20","created":1733130000,"type":"payment_intent.succeeded","livemode":false,"data":{"object":{"id":"pi_3Q2w","object":"payment_intent","amount":4999,"currency":"inr","customer":"cus_42","status":"succeeded","metadata":{"order_id":"1042"}}}}`,
  github: `{"action":"opened","number":42,"pull_request":{"id":1,"title":"Add dark mode","state":"open","user":{"login":"octocat"},"head":{"ref":"feat/dark-mode","sha":"6dcb09b"},"base":{"ref":"main"},"draft":false},"repository":{"full_name":"acme/web","private":true},"sender":{"login":"octocat"}}`,
  slack: `{"token":"Jhj5dZrVaK7ZwHHjRyZWjbDl","team_id":"T061EG9R6","event":{"type":"app_mention","user":"U061F7AUR","text":"<@U0LAN0Z89> deploy to staging","channel":"C0LAN2Q65","ts":"1733130000.000200"},"type":"event_callback","event_id":"Ev0LAN670R","event_time":1733130000}`,
  razorpay: `{"entity":"event","account_id":"acc_BFQ7uQEaa7j2z7","event":"payment.captured","contains":["payment"],"payload":{"payment":{"entity":{"id":"pay_DESlfW9H8K9uqM","amount":49900,"currency":"INR","status":"captured","method":"upi","vpa":"user@okaxis","email":"ada@example.com"}}},"created_at":1733130000}`,
  raw: `POST /webhooks/orders HTTP/1.1\nHost: api.example.com\nContent-Type: application/json\nX-Signature-256: sha256=1f2e3d…\nUser-Agent: Shopify-Captain-Hook\n\n{"id":820982911946154500,"email":"jon@example.com","total_price":"199.00","line_items":[{"title":"IPod Nano","quantity":1}]}`,
};

const KNOWN: [RegExp, string][] = [[/"object":"event"[\s\S]*"api_version"/, "Stripe"], [/"pull_request"|"repository"[\s\S]*"sender"/, "GitHub"], [/"event_callback"|"team_id"/, "Slack"], [/"entity":"event"[\s\S]*"account_id"/, "Razorpay"], [/"line_items"[\s\S]*"total_price"/, "Shopify"], [/"type":"checkout\.session/, "Stripe Checkout"]];

function summarize(o: Record<string, unknown>, src: string): [string, string][] {
  const g = (path: string) => path.split(".").reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), o);
  const out: [string, string][] = [];
  const provider = KNOWN.find(([re]) => re.test(src))?.[1];
  if (provider) out.push(["Provider", provider]);
  for (const p of ["type", "event", "action", "id", "event_id", "created", "created_at", "event_time", "livemode"]) {
    const v = g(p);
    if (v !== undefined && typeof v !== "object") out.push([p, typeof v === "number" && /created|time/.test(p) && v > 1e9 && v < 1e11 ? `${v} (${new Date(v * 1000).toISOString()})` : String(v)]);
  }
  for (const p of ["data.object.amount", "payload.payment.entity.amount", "total_price", "amount"]) {
    const v = g(p);
    if (v !== undefined) {
      out.push(["Amount", `${v}${typeof v === "number" ? ` (${(v / 100).toFixed(2)} in major units)` : ""}`]);
      break;
    }
  }
  return out;
}

export default function WebhookViewer() {
  const [text, setText] = usePref("webhook:text", SAMPLES.stripe);
  const [view, setView] = useState<"tree" | "pretty">("tree");
  const d = useDeferredValue(text);
  const res = useMemo(() => {
    const raw = d.trim();
    let headers: [string, string][] = [];
    let body = raw;
    const http = raw.match(/^(GET|POST|PUT|PATCH|DELETE)\s+\S+\s+HTTP\/[\d.]+\r?\n([\s\S]*?)\r?\n\r?\n([\s\S]*)$/);
    if (http) {
      headers = http[2].split(/\r?\n/).map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()] as [string, string]);
      body = http[3];
    }
    try {
      let data: unknown;
      if (/^[\w%.-]+=/.test(body) && !body.startsWith("{")) data = Object.fromEntries(new URLSearchParams(body));
      else data = parseJson(body);
      if (data && typeof data === "object" && typeof (data as Record<string, unknown>).payload === "string") {
        try { (data as Record<string, unknown>).payload = JSON.parse((data as Record<string, string>).payload); } catch {}
      }
      return { headers, data, summary: summarize(data as Record<string, unknown>, body) };
    } catch (e) {
      return { headers, error: (e as Error).message };
    }
  }, [d]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {Object.keys(SAMPLES).map((k) => <button key={k} onClick={() => setText(SAMPLES[k])} className="rounded-full border border-border bg-surface px-3 py-1 text-[12.5px] capitalize hover:border-border-strong">{k === "raw" ? "Raw HTTP request" : k}</button>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Payload (JSON, form-encoded, or a raw HTTP request)"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={18} className="break-all" /></Pane>
        <div className="space-y-3">
          {res.error && <Status kind="error">{res.error}</Status>}
          {res.summary && res.summary.length > 0 && (
            <Pane title="Summary"><table className="w-full text-[13px]"><tbody>{res.summary.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-32 px-3.5 py-1.5 text-muted">{k}</td><td className="px-3.5 py-1.5 font-mono text-[12.5px] break-all">{v}</td></tr>)}</tbody></table></Pane>
          )}
          {res.headers.length > 0 && (
            <Pane title="Headers"><table className="w-full text-[12.5px]"><tbody>{res.headers.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-48 px-3.5 py-1.5 font-mono text-accent">{k}</td><td className="px-3.5 py-1.5 font-mono break-all">{v}</td></tr>)}</tbody></table></Pane>
          )}
          {res.data !== undefined && (
            <Pane title={<Segmented size="sm" value={view} onChange={setView} options={[["tree", "Tree"], ["pretty", "Pretty JSON"]]} />} actions={<CopyButton text={JSON.stringify(res.data, null, 2)} />} bodyClassName="max-h-[440px] overflow-auto">
              {view === "tree" ? <JsonTree data={res.data} defaultOpen={3} /> : <CodeEditor value={JSON.stringify(res.data, null, 2)} readOnly lang="json" minHeight="0" />}
            </Pane>
          )}
          <p className="text-xs text-faint">To verify a signature, use the HMAC Generator with your webhook secret and the raw body.</p>
        </div>
      </div>
    </div>
  );
}
