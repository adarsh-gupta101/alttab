"use client";

import { useDeferredValue, useEffect, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, XCircle } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, TextArea } from "@/components/ui/kit";

type Kind = "email" | "url" | "uuid" | "ip" | "card" | "iban" | "ifsc" | "swift";
interface Res {
  value: string;
  ok: boolean;
  detail: string;
}

const SAMPLES: Record<Kind, string> = {
  email: "ada@example.com\nalan.turing+lab@cs.ox.ac.uk\nnot-an-email\nuser@localhost\nfirst..last@example.com\n\"quoted name\"@example.org",
  url: "https://example.com/path?q=1#top\nhttp://localhost:3000\nftp://files.example.com/a.zip\nexample.com\nhttps://exa mple.com\nhttps://user:pw@host.io:8443/x",
  uuid: "3f2b8c1e-9d4a-4c7e-8b1f-0a2d3e4f5a6b\n0190f3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b\n00000000-0000-0000-0000-000000000000\n3f2b8c1e9d4a4c7e8b1f0a2d3e4f5a6b\nnot-a-uuid",
  ip: "192.168.1.20\n10.0.0.256\n8.8.8.8\n2001:db8::ff00:42:8329\n::1\n127.000.000.001\nfe80::1%eth0",
  card: "4111 1111 1111 1111\n5555-5555-5555-4444\n3782 822463 10005\n6521 1111 1111 1117\n4111 1111 1111 1112",
  iban: "DE89 3704 0044 0532 0130 00\nGB82 WEST 1234 5698 7654 32\nFR14 2004 1010 0505 0001 3M02 606\nDE89 3704 0044 0532 0130 01",
  ifsc: "SBIN0000300\nHDFC0001234\nICIC0ABC123\nSBIN1000300\nABCD012345",
  swift: "DEUTDEFF\nHSBCGB2L\nSBININBB104\nCHASUS33XXX\nABC123",
};

const LABEL: Record<Kind, string> = { email: "email addresses", url: "URLs", uuid: "UUIDs", ip: "IP addresses", card: "card numbers", iban: "IBANs", ifsc: "IFSC codes", swift: "SWIFT/BIC codes" };

function luhn(d: string) {
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = +d[d.length - 1 - i];
    if (i % 2) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

function cardNetwork(d: string) {
  if (/^4/.test(d)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(d)) return "Mastercard";
  if (/^3[47]/.test(d)) return "American Express";
  if (/^(60|65|81|82|508)/.test(d)) return "RuPay";
  if (/^6(011|5)/.test(d)) return "Discover";
  if (/^35/.test(d)) return "JCB";
  if (/^3(0[0-5]|[68])/.test(d)) return "Diners Club";
  if (/^62/.test(d)) return "UnionPay";
  if (/^(5018|5020|5038|6304|6759|676[1-3])/.test(d)) return "Maestro";
  return "Unknown network";
}

const IFSC_BANKS: Record<string, string> = { SBIN: "State Bank of India", HDFC: "HDFC Bank", ICIC: "ICICI Bank", UTIB: "Axis Bank", KKBK: "Kotak Mahindra Bank", PUNB: "Punjab National Bank", BARB: "Bank of Baroda", CNRB: "Canara Bank", UBIN: "Union Bank of India", IDIB: "Indian Bank", YESB: "Yes Bank", INDB: "IndusInd Bank", IDFB: "IDFC First Bank", BKID: "Bank of India", FDRL: "Federal Bank", RATN: "RBL Bank" };

function ipv4(s: string) {
  const p = s.split(".");
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || +x > 255)) return null;
  const leading = p.some((x) => x.length > 1 && x.startsWith("0"));
  const a = +p[0], b = +p[1];
  const kind = a === 10 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) ? "private (RFC 1918)" : a === 127 ? "loopback" : a === 169 && b === 254 ? "link-local" : a >= 224 && a < 240 ? "multicast" : a === 100 && b >= 64 && b < 128 ? "carrier-grade NAT" : a === 0 ? "this network" : "public";
  return { kind, leading };
}

function ipv6(s: string) {
  const zone = s.split("%");
  const v = zone[0];
  if (!/^[0-9a-f:.]+$/i.test(v) || (v.match(/::/g) ?? []).length > 1) return null;
  try {
    new URL(`http://[${v}]/`);
  } catch {
    return null;
  }
  const lower = v.toLowerCase();
  const kind = lower === "::1" ? "loopback" : lower.startsWith("fe80") ? "link-local" : /^f[cd]/.test(lower) ? "unique local (private)" : lower.startsWith("ff") ? "multicast" : lower.startsWith("2001:db8") ? "documentation" : "global unicast";
  return { kind, zone: zone[1] };
}

async function check(kind: Kind, v: string): Promise<Res> {
  const value = v.trim();
  switch (kind) {
    case "email": {
      const m = value.match(/^("(?:[^"\\]|\\.)+"|[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*)@((?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63})$/);
      if (!m) {
        const why = !value.includes("@") ? "missing @" : value.includes("..") ? "two dots in a row" : !/\.[A-Za-z]{2,}$/.test(value) ? "domain has no top-level domain" : "invalid characters or structure";
        return { value, ok: false, detail: why };
      }
      const role = /^(admin|info|support|sales|noreply|no-reply|postmaster|webmaster)$/i.test(m[1]) ? " · role address" : "";
      const free = /^(gmail|yahoo|outlook|hotmail|icloud|proton|protonmail|aol|gmx|zoho)\./i.test(m[2]) ? " · free provider" : "";
      return { value, ok: m[1].length <= 64 && value.length <= 254, detail: `local “${m[1]}”, domain “${m[2]}”${role}${free}` };
    }
    case "url": {
      try {
        const u = new URL(value);
        if (/\s/.test(value)) throw new Error();
        return { value, ok: true, detail: `${u.protocol.replace(":", "")} · host ${u.hostname}${u.port ? ":" + u.port : ""} · path ${u.pathname}${u.search ? ` · ${u.searchParams.size} param(s)` : ""}${u.username ? " · has credentials" : ""}` };
      } catch {
        return { value, ok: false, detail: /^[\w.-]+\.[a-z]{2,}/i.test(value) ? "missing scheme (try https://)" : "not a valid absolute URL" };
      }
    }
    case "uuid": {
      const m = value.replace(/[{}]/g, "").match(/^([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})$/i);
      if (!m) return { value, ok: false, detail: "must be 32 hex digits (8-4-4-4-12)" };
      const hex = m.slice(1).join("").toLowerCase();
      if (/^0+$/.test(hex)) return { value, ok: true, detail: "nil UUID" };
      if (/^f+$/.test(hex)) return { value, ok: true, detail: "max UUID" };
      const ver = parseInt(hex[12], 16);
      const variant = parseInt(hex[16], 16);
      const varName = variant >= 8 && variant <= 11 ? "RFC 9562" : variant < 8 ? "NCS (legacy)" : variant < 14 ? "Microsoft" : "reserved";
      return { value, ok: ver >= 1 && ver <= 8 && varName === "RFC 9562", detail: `version ${ver} · variant ${varName}${value.includes("-") ? "" : " · no hyphens"}` };
    }
    case "ip": {
      const v4 = ipv4(value);
      if (v4) return { value, ok: !v4.leading, detail: `IPv4 · ${v4.kind}${v4.leading ? " · leading zeros are ambiguous (octal?)" : ""}` };
      const v6 = ipv6(value);
      if (v6) return { value, ok: true, detail: `IPv6 · ${v6.kind}${v6.zone ? ` · zone ${v6.zone}` : ""}` };
      return { value, ok: false, detail: /^\d+\.\d+\.\d+\.\d+$/.test(value) ? "an octet is above 255" : "not an IPv4 or IPv6 address" };
    }
    case "card": {
      const d = value.replace(/[\s-]/g, "");
      if (!/^\d{12,19}$/.test(d)) return { value, ok: false, detail: "must be 12–19 digits" };
      const ok = luhn(d);
      return { value, ok, detail: `${cardNetwork(d)} · ${d.length} digits · Luhn ${ok ? "passes" : "fails"}` };
    }
    case "iban": {
      const it = await import("ibantools");
      const e = it.electronicFormatIBAN(value) ?? "";
      const res = it.validateIBAN(e);
      const reasons: Record<number, string> = { 0: "unsupported country", 1: "wrong length for this country", 2: "invalid BBAN format", 3: "wrong check digits", 4: "wrong account checksum" };
      return { value, ok: res.valid, detail: res.valid ? `${regionName(e.slice(0, 2))} · ${e.length} characters · ${it.friendlyFormatIBAN(e)}` : (res.errorCodes.map((c) => reasons[c] ?? `error ${c}`).join(", ") || "invalid") };
    }
    case "ifsc": {
      const v2 = value.toUpperCase();
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v2)) return { value, ok: false, detail: v2.length !== 11 ? `must be 11 characters (has ${v2.length})` : v2[4] !== "0" ? "5th character must be 0" : "first 4 characters must be letters" };
      return { value, ok: true, detail: `bank ${v2.slice(0, 4)}${IFSC_BANKS[v2.slice(0, 4)] ? ` (${IFSC_BANKS[v2.slice(0, 4)]})` : ""} · branch ${v2.slice(5)}` };
    }
    case "swift": {
      const v2 = value.toUpperCase();
      const m = v2.match(/^([A-Z]{4})([A-Z]{2})([A-Z0-9]{2})([A-Z0-9]{3})?$/);
      if (!m) return { value, ok: false, detail: "must be 8 or 11 characters: 4 bank letters, 2 country letters, 2 location, optional 3 branch" };
      let country = m[2];
      try {
        country = new Intl.DisplayNames(["en"], { type: "region" }).of(m[2]) ?? m[2];
      } catch {}
      return { value, ok: country !== m[2] || m[2] === "XK", detail: `bank ${m[1]} · ${country} · location ${m[3]}${m[3][1] === "0" ? " (test BIC)" : ""} · ${m[4] ? `branch ${m[4]}` : "head office"}` };
    }
  }
}

export default function ValueCheck({ preset }: ToolProps) {
  const kind = (preset?.kind as Kind) ?? "email";
  const [text, setText] = usePref(`vc:${kind}`, SAMPLES[kind]);
  const deferred = useDeferredValue(text);
  const [rows, setRows] = useState<Res[]>([]);

  useEffect(() => {
    let c = false;
    Promise.all(deferred.split("\n").filter((l) => l.trim()).slice(0, 5000).map((l) => check(kind, l))).then((r) => !c && setRows(r));
    return () => {
      c = true;
    };
  }, [deferred, kind]);

  const valid = rows.filter((r) => r.ok);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <Pane title={`One or more ${LABEL[kind]}, one per line`}>
        <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={18} />
      </Pane>
      <Pane
        title={
          <span className="normal-case">
            <span className="text-ok">{valid.length} valid</span> · <span className="text-bad">{rows.length - valid.length} invalid</span>
          </span>
        }
        actions={<CopyButton text={valid.map((r) => r.value).join("\n")} label="Copy valid" />}
        bodyClassName="max-h-[520px] overflow-auto"
      >
        <table className="w-full text-[13px]">
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-border align-top last:border-0">
                <td className="w-8 py-2.5 pl-3.5">{r.ok ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <XCircle className="h-4 w-4 text-bad" />}</td>
                <td className="px-2 py-2.5 font-mono text-[12.5px] break-all">{r.value}</td>
                <td className={clsx("px-3.5 py-2.5 text-[12.5px]", r.ok ? "text-muted" : "text-bad")}>{r.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Pane>
    </div>
  );
}

function regionName(code: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}
